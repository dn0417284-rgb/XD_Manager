import type { Order, ShipmentStatus } from './api';

type ApiStatus = Order['status'] | ShipmentStatus
  | NonNullable<Order['paymentStatus']> | NonNullable<Order['returnStatus']>;

const labels = {
  PENDING: 'Chờ xác nhận',
  AWAITING_PAYMENT: 'Chờ thanh toán',
  CONFIRMED: 'Đã xác nhận',
  PREPARING: 'Đang chuẩn bị hàng',
  SHIPPING: 'Đang giao hàng',
  IN_TRANSIT: 'Đang giao hàng',
  READY_TO_PICK: 'Chờ lấy hàng',
  PICKED: 'Đã lấy hàng',
  DELIVERING: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  DELIVERY_FAILED: 'Giao hàng thất bại',
  COMPLETED: 'Hoàn thành',
  CANCELLATION_REQUESTED: 'Chờ xác nhận hủy đơn',
  CANCELLED: 'Đã hủy',
  PAID: 'Đã thanh toán',
  EXPIRED: 'Đã hết hạn thanh toán',
  FAILED: 'Thanh toán thất bại',
  PROCESSING: 'Đang xử lý',
  REFUND_PENDING: 'Chờ hoàn tiền',
  REFUNDED: 'Đã hoàn tiền',
  RETURN_REQUESTED: 'Yêu cầu trả hàng',
  REQUESTED: 'Yêu cầu trả hàng',
  APPROVED: 'Đã duyệt yêu cầu trả hàng',
  REJECTED: 'Đã từ chối yêu cầu trả hàng',
  RETURNING: 'Đang hoàn hàng về kho',
  RETURNED: 'Đã hoàn hàng về kho',
  RECEIVED: 'Đã nhận hàng trả, chờ hoàn tiền',
} satisfies Record<ApiStatus, string> & Record<string, string>;

export function statusLabel(status: unknown): string {
  return typeof status === 'string' && Object.hasOwn(labels, status)
    ? labels[status as keyof typeof labels]
    : 'Chưa xác định';
}

export function paymentStatusLabel(status: string): string {
  return status === 'PENDING' ? labels.AWAITING_PAYMENT : statusLabel(status);
}
