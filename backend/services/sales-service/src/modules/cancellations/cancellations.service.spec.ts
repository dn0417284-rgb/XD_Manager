import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT, isPaid } from './cancellation.rules';
import { parseCreateCancellation, parseDecision } from './cancellations.dto';
import { CancellationsService } from './cancellations.service';

const orderRow = (over: object = {}) => ({
  id: 'o1', customer_id: 'u1', status: 'AWAITING_CONFIRMATION', payment_method: 'COD',
  grand_total: '355000', reservation_id: 'resv-1', version: 2, ...over,
});
const requestRow = (over: object = {}) => ({
  id: 'r1', orderId: 'o1', customerId: 'u1', reason: 'Đổi ý', status: 'REQUESTED', version: 1, ...over,
});

function setup(order: object | null = orderRow(), request: object | null = requestRow()) {
  const queries: { sql: string; params: any[] }[] = [];
  const manager: any = {
    query: jest.fn(async (sql: string, params: any[] = []) => {
      queries.push({ sql, params });
      return sql.includes('FROM orders') ? (order ? [order] : []) : undefined;
    }),
    insert: jest.fn(),
    update: jest.fn(),
    findOneBy: jest.fn().mockResolvedValue(request),
    findOneOrFail: jest.fn().mockResolvedValue(request),
    findOneByOrFail: jest.fn().mockResolvedValue(request),
  };
  const coupons = { release: jest.fn().mockResolvedValue(true) };
  const dataSource = { transaction: (work: any) => work(manager) };
  const service = new CancellationsService({} as any, dataSource as any, coupons as any);
  const outbox = () => queries.filter((q) => q.sql.includes('INTO outbox_messages'));
  return { service, manager, coupons, queries, outbox };
}

describe('request', () => {
  it('khách gửi yêu cầu cho đơn của mình', async () => {
    const { service, manager } = setup();
    await service.request('u1', 'o1', { reason: 'Đổi ý' });
    expect(manager.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      orderId: 'o1', customerId: 'u1', reason: 'Đổi ý',
    }));
  });

  it('đơn của người khác hoặc không có: 404', async () => {
    await expect(setup(orderRow({ customer_id: 'u2' })).service.request('u1', 'o1', { reason: 'x' }))
      .rejects.toThrow(NotFoundException);
    await expect(setup(null).service.request('u1', 'o1', { reason: 'x' })).rejects.toThrow(NotFoundException);
  });

  it.each(['RETURN_REQUESTED', 'CANCELLED', 'DELIVERED', 'COMPLETED'])('đơn %s không hủy được', async (status) => {
    const { service, manager } = setup(orderRow({ status }));
    await expect(service.request('u1', 'o1', { reason: 'x' })).rejects.toThrow(ConflictException);
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('trùng khóa duy nhất: CANCELLATION_ALREADY_REQUESTED', async () => {
    const { service, manager } = setup();
    manager.insert.mockRejectedValue({ driverError: { code: 'ER_DUP_ENTRY' } });
    const error = await service.request('u1', 'o1', { reason: 'x' }).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'CANCELLATION_ALREADY_REQUESTED' });
  });
});

describe('approve', () => {
  it('đơn COD có giữ hàng: hủy đơn, nhả coupon, ghi lịch sử, chỉ có lệnh kho', async () => {
    const { service, manager, coupons, queries, outbox } = setup();
    const result = await service.approve('own1', 'r1', { expectedVersion: 1, note: null });

    expect(queries.some((q) => q.sql.startsWith('UPDATE orders') && q.params[0] === 'CANCELLED')).toBe(true);
    expect(queries.find((q) => q.sql.includes('order_status_history'))!.params)
      .toEqual([expect.any(String), 'o1', 'AWAITING_CONFIRMATION', 'own1', 'Đổi ý']);
    expect(coupons.release).toHaveBeenCalledWith(manager, 'o1');
    expect(outbox().map((q) => q.params[2])).toEqual([INVENTORY_RELEASE_EVENT]);
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), { id: 'r1' },
      expect.objectContaining({ status: 'APPROVED', decidedBy: 'own1', version: 2 }));
    expect(queries.some((q) => q.sql.includes('audit_logs'))).toBe(true);
    expect(result.orderStatus).toBe('CANCELLED');
  });

  it('đơn ONLINE đã thu tiền: có thêm lệnh hoàn đủ grand_total', async () => {
    const { service, outbox } = setup(orderRow({ payment_method: 'ONLINE', status: 'PAID', grand_total: '340000' }));
    await service.approve('own1', 'r1', { expectedVersion: 1, note: 'ok' });
    expect(outbox().map((q) => q.params[2])).toEqual([INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT]);
    const refund = JSON.parse(outbox()[1].params[4]);
    expect(refund).toMatchObject({ orderId: 'o1', amount: '340000' });
    expect(refund.commandId).toBe(outbox()[1].params[0]);
  });

  it('ONLINE còn AWAITING_PAYMENT: chưa có lệnh hoàn', async () => {
    const { service, outbox } = setup(orderRow({ payment_method: 'ONLINE', status: 'AWAITING_PAYMENT' }));
    await service.approve('own1', 'r1', { expectedVersion: 1, note: null });
    expect(outbox().map((q) => q.params[2])).toEqual([INVENTORY_RELEASE_EVENT]);
  });

  it('không có reservation_id thì không có lệnh kho', async () => {
    const { service, outbox } = setup(orderRow({ reservation_id: null }));
    await service.approve('own1', 'r1', { expectedVersion: 1, note: null });
    expect(outbox()).toHaveLength(0);
  });

  it('sai expectedVersion hoặc đã quyết định: 409, không đổi gì', async () => {
    for (const [request, version, code] of [
      [requestRow({ version: 2 }), 1, 'VERSION_CONFLICT'],
      [requestRow({ status: 'REJECTED', version: 2 }), 2, 'CANCELLATION_NOT_PENDING'],
    ] as const) {
      const { service, coupons, queries } = setup(orderRow(), request);
      const error = await service.approve('own1', 'r1', { expectedVersion: version, note: null }).catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code });
      expect(coupons.release).not.toHaveBeenCalled();
      expect(queries.some((q) => q.sql.startsWith('UPDATE'))).toBe(false);
    }
  });

  it('đơn đã đổi trạng thái không còn hủy được', async () => {
    const { service, coupons } = setup(orderRow({ status: 'RETURN_REQUESTED' }));
    const error = await service.approve('own1', 'r1', { expectedVersion: 1, note: null }).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'ORDER_NOT_CANCELLABLE' });
    expect(coupons.release).not.toHaveBeenCalled();
  });

  it('không tìm thấy yêu cầu: 404', async () => {
    await expect(setup(orderRow(), null).service.approve('own1', 'r1', { expectedVersion: 1, note: null }))
      .rejects.toThrow(NotFoundException);
  });
});

describe('reject', () => {
  it('chỉ đổi yêu cầu, không đụng tới đơn, coupon hay outbox', async () => {
    const { service, manager, coupons, queries, outbox } = setup();
    const result = await service.reject('own1', 'r1', { expectedVersion: 1, note: 'Đã đóng gói' });
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), { id: 'r1' },
      expect.objectContaining({ status: 'REJECTED', decisionNote: 'Đã đóng gói' }));
    expect(queries.some((q) => q.sql.startsWith('UPDATE orders'))).toBe(false);
    expect(coupons.release).not.toHaveBeenCalled();
    expect(outbox()).toHaveLength(0);
    expect(result.orderStatus).toBe('AWAITING_CONFIRMATION');
  });
});

describe('dto và quy tắc', () => {
  it('reason bắt buộc, tối đa 1000 ký tự', () => {
    expect(parseCreateCancellation({ reason: ' Đổi ý ' })).toEqual({ reason: 'Đổi ý' });
    for (const body of [{}, { reason: '  ' }, { reason: 5 }, { reason: 'x'.repeat(1001) }, null]) {
      expect(() => parseCreateCancellation(body)).toThrow(BadRequestException);
    }
  });

  it('approve cho phép thiếu note, reject bắt buộc note', () => {
    expect(parseDecision({ expectedVersion: 1 }, false)).toEqual({ expectedVersion: 1, note: null });
    expect(() => parseDecision({ expectedVersion: 1 }, true)).toThrow(BadRequestException);
    expect(parseDecision({ expectedVersion: 3, note: 'ok' }, true)).toEqual({ expectedVersion: 3, note: 'ok' });
  });

  it.each([undefined, 0, 1.5, '1', -1])('từ chối expectedVersion %p', (expectedVersion) => {
    expect(() => parseDecision({ expectedVersion }, false)).toThrow(BadRequestException);
  });

  it('isPaid', () => {
    expect(isPaid({ payment_method: 'COD', status: 'CONFIRMED' })).toBe(false);
    expect(isPaid({ payment_method: 'ONLINE', status: 'AWAITING_PAYMENT' })).toBe(false);
    expect(isPaid({ payment_method: 'ONLINE', status: 'PAID' })).toBe(true);
  });
});
