import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { COMMAND_ROUTES, RELAYED_EVENT_TYPES } from './command-routes';
import { parseInboundEvent } from './events.dto';
import { EventsService } from './events.service';
import { InternalTokenGuard } from './internal-token.guard';
import { backoffMs, OutboxRelayWorker } from './outbox-relay.worker';
import { DeadlineMonitorWorker } from './deadline-monitor.worker';
import {
  INVENTORY_ISSUE_EVENT, INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT,
} from './workflow.rules';

const valid = { eventId: 'e1', source: 'payment-service', type: 'payment.succeeded', data: { orderId: 'o1' } };

describe('parseInboundEvent', () => {
  it('nhận sự kiện hợp lệ và chuẩn hóa amount, deliveredAt', () => {
    expect(parseInboundEvent({
      ...valid, type: 'shipment.delivered', data: { orderId: 'o1', amount: 340000, deliveredAt: '2026-12-10T08:00:00+07:00' },
    })).toMatchObject({ orderId: 'o1', amount: '340000', deliveredAt: new Date('2026-12-10T01:00:00Z') });
    expect(parseInboundEvent(valid)).toMatchObject({ amount: null, deliveredAt: null });
  });

  it.each([
    [{ ...valid, eventId: '' }], [{ ...valid, eventId: 'x'.repeat(37) }], [{ ...valid, source: 'Có Dấu' }],
    [{ ...valid, type: 'order.created' }], [{ ...valid, data: {} }], [{ ...valid, data: { orderId: 'a/b' } }],
    [{ ...valid, data: { orderId: 'o1', amount: 0 } }], [{ ...valid, data: { orderId: 'o1', amount: -5 } }],
    [{ ...valid, data: { orderId: 'o1', amount: 1.5 } }],
    [{ ...valid, data: { orderId: 'o1', deliveredAt: '2026-12-10T08:00:00' } }],   // thiếu múi giờ
    [{ ...valid, data: { orderId: 'o1', deliveredAt: 'hôm qua Z' } }], [null], [undefined],
  ])('từ chối %j', (body) => {
    expect(() => parseInboundEvent(body)).toThrow(BadRequestException);
  });
});

describe('InternalTokenGuard', () => {
  const run = (headers: object) => new InternalTokenGuard().canActivate({
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as any);
  afterEach(() => { delete process.env.INTERNAL_SERVICE_TOKEN; });

  it('cho qua khi đúng token', () => {
    process.env.INTERNAL_SERVICE_TOKEN = 'secret';
    expect(run({ 'x-internal-token': 'secret' })).toBe(true);
  });

  it('401 khi sai, thiếu, hoặc server chưa cấu hình token (kể cả gửi chuỗi rỗng)', () => {
    process.env.INTERNAL_SERVICE_TOKEN = 'secret';
    expect(() => run({ 'x-internal-token': 'secreT' })).toThrow(UnauthorizedException);
    expect(() => run({})).toThrow(UnauthorizedException);
    delete process.env.INTERNAL_SERVICE_TOKEN;
    expect(() => run({ 'x-internal-token': '' })).toThrow(UnauthorizedException);
    expect(() => run({ 'x-internal-token': 'undefined' })).toThrow(UnauthorizedException);
  });
});

describe('command routes và backoff', () => {
  it('có đường gửi cho cả ba loại lệnh, mã hóa id trong đường dẫn', () => {
    expect(RELAYED_EVENT_TYPES.sort()).toEqual([INVENTORY_ISSUE_EVENT, INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT].sort());
    expect(COMMAND_ROUTES[INVENTORY_RELEASE_EVENT].path({ reservationId: 'a/../b' })).toBe('/reservations/a%2F..%2Fb/release');
    expect(COMMAND_ROUTES[INVENTORY_ISSUE_EVENT].path({ reservationId: 'r1' })).toBe('/reservations/r1/issue');
    expect(COMMAND_ROUTES[PAYMENT_REFUND_EVENT].path({})).toBe('/refunds');
  });

  it('backoff tăng gấp đôi, tối đa 30 phút', () => {
    expect([1, 2, 3].map(backoffMs)).toEqual([10_000, 20_000, 40_000]);
    expect(backoffMs(10)).toBe(30 * 60_000);
  });
});

describe('worker chỉ chạy khi WORKFLOWS_ENABLED=true', () => {
  afterEach(() => { delete process.env.WORKFLOWS_ENABLED; });

  it.each([undefined, 'false', '1', 'TRUE'])('WORKFLOWS_ENABLED=%p thì không khởi động', (value) => {
    if (value !== undefined) process.env.WORKFLOWS_ENABLED = value;
    const relay = new OutboxRelayWorker({} as any); const monitor = new DeadlineMonitorWorker({} as any, {} as any);
    relay.onModuleInit(); monitor.onModuleInit();
    expect((relay as any).timer).toBeUndefined();
    expect((monitor as any).timer).toBeUndefined();
  });

  it('bật thì có timer, và onModuleDestroy dừng lại', () => {
    process.env.WORKFLOWS_ENABLED = 'true';
    const relay = new OutboxRelayWorker({} as any);
    relay.onModuleInit();
    expect((relay as any).timer).toBeDefined();
    relay.onModuleDestroy();
  });
});

describe('EventsService', () => {
  const now = new Date('2026-12-14T03:00:00Z');
  const order = (over: object = {}) => ({
    id: 'o1', customer_id: 'u1', status: 'AWAITING_PAYMENT', payment_method: 'ONLINE', grand_total: '340000',
    reservation_id: 'resv-1', version: 1, ...over,
  });

  function setup(row: object | null, affectedRows = 1) {
    const manager = { query: jest.fn().mockResolvedValue({ affectedRows }) };
    const actions = {
      lockOrder: jest.fn().mockResolvedValue(row), transition: jest.fn(), enqueue: jest.fn(), audit: jest.fn(),
    };
    const service = new EventsService({ transaction: (work: any) => work(manager) } as any, actions as any);
    return { service, manager, actions };
  }
  const event = (type: string, extra: object = {}) =>
    parseInboundEvent({ eventId: 'e1', source: 'x', type, data: { orderId: 'o1', ...extra } });

  it('sự kiện trùng: không đụng tới đơn', async () => {
    const { service, actions } = setup(order(), 0);
    expect(await service.handle(event('payment.succeeded'))).toEqual({ result: 'DUPLICATE' });
    expect(actions.lockOrder).not.toHaveBeenCalled();
  });

  it('đơn không tồn tại: 404 (transaction rollback nên inbox không bị ghi)', async () => {
    await expect(setup(null).service.handle(event('payment.succeeded'))).rejects.toThrow(NotFoundException);
  });

  it('thanh toán thành công: AWAITING_PAYMENT -> PAID, không có lệnh hoàn', async () => {
    const { service, actions } = setup(order());
    expect(await service.handle(event('payment.succeeded'))).toEqual({ result: 'PROCESSED', orderStatus: 'PAID' });
    expect(actions.transition).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'PAID', 'PAYMENT_EVENT', null);
    expect(actions.enqueue).not.toHaveBeenCalled();
  });

  it('thanh toán đến sau khi hủy: hoàn đúng số tiền trong sự kiện, thiếu thì dùng grand_total', async () => {
    const withAmount = setup(order({ status: 'CANCELLED' }));
    await withAmount.service.handle(event('payment.succeeded', { amount: 300000 }));
    expect(withAmount.actions.enqueue).toHaveBeenCalledWith(
      expect.anything(), 'o1', PAYMENT_REFUND_EVENT, expect.any(String), expect.objectContaining({ amount: '300000' }));
    expect(withAmount.actions.transition).not.toHaveBeenCalled();

    const without = setup(order({ status: 'CANCELLED' }));
    await without.service.handle(event('payment.succeeded'));
    expect(without.actions.enqueue).toHaveBeenCalledWith(
      expect.anything(), 'o1', PAYMENT_REFUND_EVENT, expect.any(String), expect.objectContaining({ amount: '340000' }));
  });

  it('thanh toán cho đơn đang ở trạng thái khác: bỏ qua', async () => {
    const { service, actions } = setup(order({ status: 'SHIPPING' }));
    expect((await service.handle(event('payment.succeeded'))).result).toBe('IGNORED');
    expect(actions.transition).not.toHaveBeenCalled();
    expect(actions.enqueue).not.toHaveBeenCalled();
  });

  it('đã bàn giao: SHIPPING + lệnh xuất kho; thiếu reservation thì không có lệnh', async () => {
    const a = setup(order({ status: 'PREPARING' }));
    expect(await a.service.handle(event('shipment.handed_over'))).toEqual({ result: 'PROCESSED', orderStatus: 'SHIPPING' });
    expect(a.actions.enqueue).toHaveBeenCalledWith(
      expect.anything(), 'o1', INVENTORY_ISSUE_EVENT, expect.any(String), { orderId: 'o1', reservationId: 'resv-1' });
    const b = setup(order({ status: 'PREPARING', reservation_id: null }));
    await b.service.handle(event('shipment.handed_over'));
    expect(b.actions.enqueue).not.toHaveBeenCalled();
  });

  it.each(['AWAITING_PAYMENT', 'CANCELLED', 'DELIVERED'])('bàn giao khi đơn %s: bỏ qua', async (status) => {
    const { service, actions } = setup(order({ status }));
    expect((await service.handle(event('shipment.handed_over'))).result).toBe('IGNORED');
    expect(actions.transition).not.toHaveBeenCalled();
  });

  it('đã giao: DELIVERED, hạn nghiệm thu = giao + 5 ngày; không có deliveredAt thì dùng giờ nhận', async () => {
    const { service, actions } = setup(order({ status: 'SHIPPING' }));
    await service.handle(event('shipment.delivered'), now);
    const params = actions.transition.mock.calls[0][6];
    expect(params).toEqual([now, new Date('2026-12-19T03:00:00Z')]);
    expect(actions.transition.mock.calls[0][2]).toBe('DELIVERED');
  });

  it('đã giao nhưng đơn chưa SHIPPING: bỏ qua', async () => {
    const { service, actions } = setup(order({ status: 'CANCELLED' }));
    expect((await service.handle(event('shipment.delivered'))).result).toBe('IGNORED');
    expect(actions.transition).not.toHaveBeenCalled();
  });
});
