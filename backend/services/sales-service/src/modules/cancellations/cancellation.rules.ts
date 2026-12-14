/**
 * GIẢ ĐỊNH về vòng đời đơn: chỉ AWAITING_PAYMENT, AWAITING_CONFIRMATION đã thấy trong dữ liệu mẫu.
 * Các trạng thái còn lại là suy đoán cho giai đoạn trước bàn giao; đối chiếu với orders.
 */
export const CANCELLABLE_STATUSES = [
  'AWAITING_PAYMENT', 'AWAITING_CONFIRMATION', 'PAID', 'CONFIRMED', 'PREPARING',
] as const;

/** Tên sự kiện gửi qua outbox (giả định, workflows phải dùng cùng tên). */
export const INVENTORY_RELEASE_EVENT = 'inventory.reservation.release_requested';
export const PAYMENT_REFUND_EVENT = 'payment.refund.requested';

export interface OrderRow {
  id: string;
  customer_id: string;
  status: string;
  payment_method: string;
  grand_total: string;
  reservation_id: string | null;
  version: number;
}

export const isCancellable = (status: string) =>
  (CANCELLABLE_STATUSES as readonly string[]).includes(status);

/**
 * GIẢ ĐỊNH: đơn ONLINE đã qua AWAITING_PAYMENT nghĩa là tiền đã thu. COD thì chưa thu gì.
 * Đơn AWAITING_PAYMENT bị hủy không tạo lệnh hoàn; nếu tiền về muộn, workflows phải hoàn.
 */
export const isPaid = (order: Pick<OrderRow, 'payment_method' | 'status'>) =>
  order.payment_method === 'ONLINE' && order.status !== 'AWAITING_PAYMENT';
