import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { type InboundEvent } from './events.dto';
import { OrderActions, type WorkflowOrder } from './order-actions';
import {
  ACCEPTANCE_DAYS, EVENT_PAYMENT_SUCCEEDED, EVENT_SHIPMENT_DELIVERED, EVENT_SHIPMENT_HANDED_OVER,
  HANDOVER_FROM_STATUSES, INVENTORY_ISSUE_EVENT, PAYMENT_REFUND_EVENT, STATUS,
} from './workflow.rules';

export type EventResult = { result: 'PROCESSED' | 'IGNORED' | 'DUPLICATE'; orderStatus?: string };

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class EventsService {
  constructor(private readonly dataSource: DataSource, private readonly actions: OrderActions) {}

  /**
   * Ghi inbox_messages và xử lý trong CÙNG một transaction: sự kiện trùng chỉ xử lý một lần,
   * còn xử lý lỗi thì rollback cả dòng inbox nên bên gửi gửi lại được.
   */
  handle(event: InboundEvent, now = new Date()): Promise<EventResult> {
    return this.dataSource.transaction(async (manager) => {
      const inserted: { affectedRows?: number } = await manager.query(
        'INSERT IGNORE INTO inbox_messages (source_service, event_id, event_type) VALUES (?, ?, ?)',
        [event.source, event.eventId, event.type],
      );
      if (!inserted.affectedRows) return { result: 'DUPLICATE' };

      const order = await this.actions.lockOrder(manager, event.orderId);
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');

      switch (event.type) {
        case EVENT_PAYMENT_SUCCEEDED: return this.onPaid(manager, order, event);
        case EVENT_SHIPMENT_HANDED_OVER: return this.onHandedOver(manager, order);
        case EVENT_SHIPMENT_DELIVERED: return this.onDelivered(manager, order, event, now);
      }
    });
  }

  private async onPaid(manager: EntityManager, order: WorkflowOrder, event: InboundEvent): Promise<EventResult> {
    if (order.status === STATUS.AWAITING_PAYMENT) {
      await this.actions.transition(manager, order, STATUS.PAID, 'PAYMENT_EVENT', null);
      return { result: 'PROCESSED', orderStatus: STATUS.PAID };
    }
    if (order.status === STATUS.CANCELLED) {
      // Thanh toán đến muộn sau khi đơn đã hủy: phải hoàn lại đúng số tiền đã thu.
      const correlationId = randomUUID();
      await this.actions.enqueue(manager, order.id, PAYMENT_REFUND_EVENT, correlationId, {
        orderId: order.id, customerId: order.customer_id, amount: event.amount ?? order.grand_total,
        reason: 'LATE_PAYMENT_AFTER_CANCEL',
      });
      await this.actions.audit(manager, 'LATE_PAYMENT_REFUND_QUEUED', order.id, correlationId, {
        amount: event.amount ?? order.grand_total,
      });
      return { result: 'PROCESSED', orderStatus: order.status };
    }
    return { result: 'IGNORED', orderStatus: order.status };
  }

  private async onHandedOver(manager: EntityManager, order: WorkflowOrder): Promise<EventResult> {
    if (!HANDOVER_FROM_STATUSES.includes(order.status)) return { result: 'IGNORED', orderStatus: order.status };
    await this.actions.transition(manager, order, STATUS.SHIPPING, 'SHIPMENT_EVENT', 'Đã bàn giao cho đơn vị vận chuyển.');
    if (order.reservation_id) {
      await this.actions.enqueue(manager, order.id, INVENTORY_ISSUE_EVENT, randomUUID(), {
        orderId: order.id, reservationId: order.reservation_id,
      });
    }
    return { result: 'PROCESSED', orderStatus: STATUS.SHIPPING };
  }

  private async onDelivered(
    manager: EntityManager, order: WorkflowOrder, event: InboundEvent, now: Date,
  ): Promise<EventResult> {
    if (order.status !== STATUS.SHIPPING) return { result: 'IGNORED', orderStatus: order.status };
    const deliveredAt = event.deliveredAt ?? now;
    await this.actions.transition(
      manager, order, STATUS.DELIVERED, 'SHIPMENT_EVENT', null,
      ', delivered_at = ?, acceptance_deadline = ?',
      [deliveredAt, new Date(deliveredAt.getTime() + ACCEPTANCE_DAYS * DAY_MS)],
    );
    return { result: 'PROCESSED', orderStatus: STATUS.DELIVERED };
  }
}
