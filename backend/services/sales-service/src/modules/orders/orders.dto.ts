import { BadRequestException } from '@nestjs/common';
import { ORDER_STATUSES, type OrderStatus } from './orders.entity';

export interface CreateOrderDto {
  items: { productId: string; quantity: number }[];
  addressId: string;
  paymentMethod: 'MOMO' | 'COD';
}

export interface UpdateOrderStatusDto {
  status: OrderStatus;
}

export interface ShippingStatusUpdateDto {
  status: 'READY_TO_PICK' | 'PICKED' | 'DELIVERING' | 'DELIVERY_FAILED' | 'RETURNING' | 'RETURNED' | 'DELIVERED' | 'CANCELLED';
}

export interface RequestOrderReturnDto { reason: string; refundAccount: string | null }
export type ResolveOrderReturnAction = 'APPROVE' | 'REJECT' | 'RECEIVED' | 'REFUNDED';
export interface ResolveOrderReturnDto { action: ResolveOrderReturnAction; refundReference: string | null }

export function parseRequestOrderReturn(body: unknown): RequestOrderReturnDto {
  const input = body as { reason?: unknown; refundAccount?: unknown } | null;
  if (!input || typeof input.reason !== 'string' || !input.reason.trim() || input.reason.trim().length > 500 ||
      (input.refundAccount !== undefined && input.refundAccount !== null && (typeof input.refundAccount !== 'string' || input.refundAccount.trim().length > 300)) ||
      Object.keys(input).some(key => !['reason', 'refundAccount'].includes(key))) {
    throw new BadRequestException('LÃ½ do tráº£ hÃ ng hoáº·c thÃ´ng tin nháº­n hoÃ n tiá»n khÃ´ng há»£p lá»‡.');
  }
  return { reason: input.reason.trim(), refundAccount: typeof input.refundAccount === 'string' ? input.refundAccount.trim() || null : null };
}

export function parseResolveOrderReturn(body: unknown): ResolveOrderReturnDto {
  const input = body as { action?: unknown; refundReference?: unknown } | null;
  const actions = ['APPROVE', 'REJECT', 'RECEIVED', 'REFUNDED'];
  if (!input || typeof input.action !== 'string' || !actions.includes(input.action) ||
      (input.refundReference !== undefined && input.refundReference !== null && (typeof input.refundReference !== 'string' || input.refundReference.trim().length > 100)) ||
      Object.keys(input).some(key => !['action', 'refundReference'].includes(key))) {
    throw new BadRequestException('Thao tÃ¡c xá»­ lÃ½ tráº£ hÃ ng khÃ´ng há»£p lá»‡.');
  }
  return { action: input.action as ResolveOrderReturnAction, refundReference: typeof input.refundReference === 'string' ? input.refundReference.trim() || null : null };
}

export function parseShippingStatusUpdate(body: unknown): ShippingStatusUpdateDto {
  const input = body as { status?: unknown } | null;
  const statuses = ['READY_TO_PICK', 'PICKED', 'DELIVERING', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'DELIVERED', 'CANCELLED'];
  if (!input || Object.keys(input).some(key => key !== 'status') || typeof input.status !== 'string' || !statuses.includes(input.status)) {
    throw new BadRequestException('Trạng thái vận chuyển không hợp lệ.');
  }
  return { status: input.status as ShippingStatusUpdateDto['status'] };
}

export function parseUpdateOrderStatus(body: unknown): UpdateOrderStatusDto {
  const input = body as { status?: unknown } | null;
  if (!input || Object.keys(input).length !== 1 || !ORDER_STATUSES.includes(input.status as OrderStatus)) {
    throw new BadRequestException('Trạng thái đơn hàng không hợp lệ.');
  }
  return { status: input.status as OrderStatus };
}

export function parseCreateOrder(body: unknown): CreateOrderDto {
  const input = body as { items?: unknown[]; addressId?: unknown; paymentMethod?: unknown } | null;
  if (!input || typeof input.addressId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.addressId) ||
      !['MOMO', 'COD'].includes(input.paymentMethod as string)) {
    throw new BadRequestException('Cần chọn địa chỉ nhận hàng và phương thức thanh toán hợp lệ.');
  }
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) {
    throw new BadRequestException('Đơn hàng phải có từ 1 đến 50 mặt hàng.');
  }

  const quantities = new Map<string, number>();
  for (const value of input.items) {
    const item = value as { productId?: unknown; quantity?: unknown } | null;
    if (typeof item?.productId !== 'string' || typeof item.quantity !== 'number' ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000 ||
        quantities.has(item.productId)) {
      throw new BadRequestException('Mỗi sản phẩm chỉ được gửi một lần với số lượng từ 1 đến 1000.');
    }
    quantities.set(item.productId, item.quantity);
  }
  return { items: [...quantities].map(([productId, quantity]) => ({ productId, quantity })), addressId: input.addressId, paymentMethod: input.paymentMethod as 'MOMO' | 'COD' };
}
