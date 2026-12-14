import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { EntityManager } from 'typeorm';
import { CouponsService } from '../coupons/coupons.service';
import { INVENTORY_RELEASE_EVENT, STATUS, SYSTEM_ACTOR_ID } from './workflow.rules';

export interface WorkflowOrder {
  id: string;
  customer_id: string;
  status: string;
  payment_method: string;
  grand_total: string;
  reservation_id: string | null;
  version: number;
}

/** Các thao tác trên đơn dùng chung cho worker và nhận sự kiện. Luôn chạy trong transaction của người gọi. */
@Injectable()
export class OrderActions {
  constructor(private readonly coupons: CouponsService) {}

  async lockOrder(manager: EntityManager, orderId: string, extraWhere = '', params: any[] = []) {
    const rows: WorkflowOrder[] = await manager.query(
      `SELECT id, customer_id, status, payment_method, grand_total, reservation_id, version
       FROM orders WHERE id = ? ${extraWhere} FOR UPDATE`, [orderId, ...params],
    );
    return rows[0] ?? null;
  }

  async transition(
    manager: EntityManager, order: WorkflowOrder, to: string, source: string, reason: string | null,
    extraSet = '', extraParams: any[] = [],
  ) {
    await manager.query(
      `UPDATE orders SET status = ?, version = version + 1${extraSet} WHERE id = ?`,
      [to, ...extraParams, order.id],
    );
    await manager.query(
      `INSERT INTO order_status_history (id, order_id, from_status, to_status, actor_id, source, reason)
       VALUES (?, ?, ?, ?, NULL, ?, ?)`,
      [randomUUID(), order.id, order.status, to, source, reason],
    );
  }

  enqueue(manager: EntityManager, orderId: string, eventType: string, correlationId: string, payload: object) {
    const id = randomUUID();
    return manager.query(
      `INSERT INTO outbox_messages (id, aggregate_type, aggregate_id, event_type, schema_version, correlation_id, payload)
       VALUES (?, 'ORDER', ?, ?, 1, ?, ?)`,
      [id, orderId, eventType, correlationId, JSON.stringify({ commandId: id, ...payload })],
    );
  }

  audit(manager: EntityManager, action: string, orderId: string, correlationId: string, detail: object) {
    return manager.query(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, entity_type, entity_id, result, correlation_id, redacted_detail)
       VALUES (?, ?, 'SYSTEM', ?, 'ORDER', ?, 'SUCCESS', ?, ?)`,
      [randomUUID(), SYSTEM_ACTOR_ID, action, orderId, correlationId, JSON.stringify(detail)],
    );
  }

  /**
   * Hủy đơn quá hạn: đổi trạng thái, nhả lượt coupon đang giữ, đóng yêu cầu hủy đang mở
   * (khách đã muốn hủy nên coi như được chấp nhận) và xếp lệnh giải phóng kho.
   * Không có lệnh hoàn: đơn quá hạn thanh toán/xác nhận chưa thu tiền.
   */
  async cancelOverdue(manager: EntityManager, order: WorkflowOrder, reason: string, now: Date) {
    const correlationId = randomUUID();
    await this.transition(manager, order, STATUS.CANCELLED, 'DEADLINE', reason);
    const couponReleased = await this.coupons.release(manager, order.id);
    await manager.query(
      `UPDATE cancellation_requests
       SET status = 'APPROVED', decided_at = ?, decision_note = ?, version = version + 1
       WHERE order_id = ? AND status = 'REQUESTED'`,
      [now, reason, order.id],
    );
    if (order.reservation_id) {
      await this.enqueue(manager, order.id, INVENTORY_RELEASE_EVENT, correlationId, {
        orderId: order.id, reservationId: order.reservation_id,
      });
    }
    await this.audit(manager, 'ORDER_CANCELLED_BY_DEADLINE', order.id, correlationId, {
      fromStatus: order.status, reason, couponReleased, inventoryReleaseQueued: Boolean(order.reservation_id),
    });
  }
}
