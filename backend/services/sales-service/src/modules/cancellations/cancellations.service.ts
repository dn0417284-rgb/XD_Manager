import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CouponsService } from '../coupons/coupons.service';
import { CancellationRequestEntity } from './cancellation-request.entity';
import {
  INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT, isCancellable, isPaid, type OrderRow,
} from './cancellation.rules';
import { type CreateCancellationDto, type DecideCancellationDto } from './cancellations.dto';

const conflict = (code: string, message: string) => new ConflictException({ code, message });

/**
 * orders, order_status_history, audit_logs và outbox_messages được ghi bằng SQL trực tiếp,
 * để module này không đăng ký trùng entity với orders và workflows.
 */
@Injectable()
export class CancellationsService {
  constructor(
    @InjectRepository(CancellationRequestEntity)
    private readonly repo: Repository<CancellationRequestEntity>,
    private readonly dataSource: DataSource,
    private readonly coupons: CouponsService,
  ) {}

  /** Khách gửi yêu cầu. Khóa đơn trước nên hai yêu cầu đồng thời chỉ một cái được nhận. */
  async request(customerId: string, orderId: string, input: CreateCancellationDto) {
    return this.dataSource.transaction(async (manager) => {
      const order = await this.lockOrder(manager, orderId);
      // Đơn của người khác trả 404 để không lộ sự tồn tại.
      if (!order || order.customer_id !== customerId) throw new NotFoundException('Không tìm thấy đơn hàng.');
      if (!isCancellable(order.status)) {
        throw conflict('ORDER_NOT_CANCELLABLE', 'Đơn hàng ở trạng thái này không thể hủy.');
      }
      const id = randomUUID();
      try {
        await manager.insert(CancellationRequestEntity, { id, orderId, customerId, reason: input.reason });
      } catch (error: any) {
        if (error?.driverError?.code === 'ER_DUP_ENTRY') {
          throw conflict('CANCELLATION_ALREADY_REQUESTED', 'Đơn này đã có yêu cầu hủy đang xử lý.');
        }
        throw error;
      }
      await this.audit(manager, customerId, 'CUSTOMER', 'CANCELLATION_REQUESTED', id, randomUUID(), { orderId });
      return this.view(await manager.findOneByOrFail(CancellationRequestEntity, { id }));
    });
  }

  /**
   * Duyệt: một transaction đổi đơn sang CANCELLED, nhả lượt coupon đang giữ, ghi lịch sử + audit
   * và ghi lệnh giải phóng kho / hoàn tiền vào outbox. Việc gửi lệnh thật thuộc workflows.
   */
  async approve(ownerId: string, id: string, input: DecideCancellationDto) {
    return this.dataSource.transaction(async (manager) => {
      const { request, order } = await this.lockBoth(manager, id, input.expectedVersion);
      if (!isCancellable(order.status)) {
        throw conflict('ORDER_NOT_CANCELLABLE', 'Đơn hàng đã chuyển trạng thái, không thể hủy.');
      }
      const correlationId = randomUUID();

      await manager.query(
        'UPDATE orders SET status = ?, version = version + 1 WHERE id = ?', ['CANCELLED', order.id],
      );
      await manager.query(
        `INSERT INTO order_status_history (id, order_id, from_status, to_status, actor_id, source, reason)
         VALUES (?, ?, ?, 'CANCELLED', ?, 'CANCELLATION', ?)`,
        [randomUUID(), order.id, order.status, ownerId, input.note ?? request.reason],
      );
      const couponReleased = await this.coupons.release(manager, order.id);

      if (order.reservation_id) {
        await this.outbox(manager, order.id, INVENTORY_RELEASE_EVENT, correlationId, {
          orderId: order.id, reservationId: order.reservation_id, cancellationRequestId: id,
        });
      }
      const refund = isPaid(order);
      if (refund) {
        await this.outbox(manager, order.id, PAYMENT_REFUND_EVENT, correlationId, {
          orderId: order.id, customerId: order.customer_id, amount: order.grand_total,
          reason: 'ORDER_CANCELLED', cancellationRequestId: id,
        });
      }

      await this.decide(manager, request, ownerId, 'APPROVED', input.note);
      await this.audit(manager, ownerId, 'OWNER', 'CANCELLATION_APPROVED', id, correlationId, {
        orderId: order.id, fromStatus: order.status, couponReleased,
        inventoryReleaseQueued: Boolean(order.reservation_id), refundQueued: refund,
      });
      return this.view(await manager.findOneByOrFail(CancellationRequestEntity, { id }), 'CANCELLED');
    });
  }

  async reject(ownerId: string, id: string, input: DecideCancellationDto) {
    return this.dataSource.transaction(async (manager) => {
      const { request, order } = await this.lockBoth(manager, id, input.expectedVersion);
      await this.decide(manager, request, ownerId, 'REJECTED', input.note);
      await this.audit(manager, ownerId, 'OWNER', 'CANCELLATION_REJECTED', id, randomUUID(), { orderId: order.id });
      return this.view(await manager.findOneByOrFail(CancellationRequestEntity, { id }), order.status);
    });
  }

  /** Luôn khóa đơn rồi mới khóa yêu cầu, cùng thứ tự với request() để tránh deadlock. */
  private async lockBoth(manager: EntityManager, id: string, expectedVersion: number) {
    const peek = await manager.findOneBy(CancellationRequestEntity, { id });
    if (!peek) throw new NotFoundException('Không tìm thấy yêu cầu hủy.');
    const order = await this.lockOrder(manager, peek.orderId);
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    const request = await manager.findOneOrFail(CancellationRequestEntity, {
      where: { id }, lock: { mode: 'pessimistic_write' },
    });
    if (request.version !== expectedVersion) {
      throw conflict('VERSION_CONFLICT', 'Yêu cầu đã được xử lý hoặc thay đổi, vui lòng tải lại.');
    }
    if (request.status !== 'REQUESTED') {
      throw conflict('CANCELLATION_NOT_PENDING', 'Yêu cầu này đã được quyết định.');
    }
    return { request, order };
  }

  private async lockOrder(manager: EntityManager, orderId: string): Promise<OrderRow | null> {
    const rows: OrderRow[] = await manager.query(
      `SELECT id, customer_id, status, payment_method, grand_total, reservation_id, version
       FROM orders WHERE id = ? FOR UPDATE`, [orderId],
    );
    return rows[0] ?? null;
  }

  private decide(
    manager: EntityManager, request: CancellationRequestEntity, ownerId: string,
    status: 'APPROVED' | 'REJECTED', note: string | null,
  ) {
    return manager.update(CancellationRequestEntity, { id: request.id }, {
      status, decidedBy: ownerId, decidedAt: new Date(), decisionNote: note, version: request.version + 1,
    });
  }

  private outbox(
    manager: EntityManager, orderId: string, eventType: string, correlationId: string, payload: object,
  ) {
    const id = randomUUID();
    return manager.query(
      `INSERT INTO outbox_messages (id, aggregate_type, aggregate_id, event_type, schema_version, correlation_id, payload)
       VALUES (?, 'ORDER', ?, ?, 1, ?, ?)`,
      [id, orderId, eventType, correlationId, JSON.stringify({ commandId: id, ...payload })],
    );
  }

  /** Không đưa lý do hay ghi chú vào audit vì có thể chứa thông tin cá nhân. */
  private audit(
    manager: EntityManager, actorId: string, role: string, action: string,
    entityId: string, correlationId: string, detail: object,
  ) {
    return manager.query(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, result, correlation_id, redacted_detail)
       VALUES (?, ?, ?, ?, 'CANCELLATION_REQUEST', ?, 'SUCCESS', ?, ?)`,
      [randomUUID(), actorId, role, action, entityId, correlationId, JSON.stringify(detail)],
    );
  }

  private view(request: CancellationRequestEntity, orderStatus?: string) {
    return {
      id: request.id,
      orderId: request.orderId,
      status: request.status,
      reason: request.reason,
      decisionNote: request.decisionNote,
      decidedAt: request.decidedAt,
      version: request.version,
      createdAt: request.createdAt,
      ...(orderStatus ? { orderStatus } : {}),
    };
  }
}
