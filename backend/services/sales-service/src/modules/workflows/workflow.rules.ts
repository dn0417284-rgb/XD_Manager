export { INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT } from '../cancellations/cancellation.rules';

/**
 * GIẢ ĐỊNH, đối chiếu với orders / các dịch vụ khác trước khi bật.
 * Sample dữ liệu chỉ có AWAITING_PAYMENT, AWAITING_CONFIRMATION, RETURN_REQUESTED.
 */
export const INVENTORY_ISSUE_EVENT = 'inventory.stock.issue_requested';

/** Loại sự kiện nhận ở POST /internal/v1/events. */
export const EVENT_PAYMENT_SUCCEEDED = 'payment.succeeded';
export const EVENT_SHIPMENT_HANDED_OVER = 'shipment.handed_over';
export const EVENT_SHIPMENT_DELIVERED = 'shipment.delivered';
export const INBOUND_EVENT_TYPES = [
  EVENT_PAYMENT_SUCCEEDED, EVENT_SHIPMENT_HANDED_OVER, EVENT_SHIPMENT_DELIVERED,
] as const;

export const STATUS = {
  AWAITING_PAYMENT: 'AWAITING_PAYMENT',
  AWAITING_CONFIRMATION: 'AWAITING_CONFIRMATION',
  PAID: 'PAID',
  SHIPPING: 'SHIPPING',
  DELIVERED: 'DELIVERED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;

/** Trạng thái được phép chuyển sang SHIPPING khi nhận sự kiện đã bàn giao. */
export const HANDOVER_FROM_STATUSES: readonly string[] = ['PAID', 'CONFIRMED', 'PREPARING'];

export const ACCEPTANCE_DAYS = 5;
export const MAX_ATTEMPTS = 10;

/** audit_logs.actor_id là NOT NULL nên việc hệ thống tự làm dùng id này. */
export const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';
