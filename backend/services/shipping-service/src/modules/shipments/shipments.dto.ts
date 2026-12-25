import { BadRequestException } from '@nestjs/common';
import type { ShipmentStatus } from './shipments.entity';

export interface CreateInternalShipmentInput {
  salesOrderId: string;
  customerId: string;
  recipient: string;
  phone: string;
  addressText: string;
  paymentMethod: 'COD' | 'MOMO';
  orderTotal: number;
}

export interface UpdateShipmentStatusInput { status: ShipmentStatus; note: string | null; failureReason: string | null }

export function parseCreateInternalShipment(value: unknown): CreateInternalShipmentInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Thông tin vận chuyển không hợp lệ.');
  const input = value as Record<string, unknown>;
  const allowed = ['salesOrderId', 'customerId', 'recipient', 'phone', 'addressText', 'paymentMethod', 'orderTotal'];
  if (Object.keys(input).some(key => !allowed.includes(key)) || Object.keys(input).length !== allowed.length ||
      typeof input.salesOrderId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.salesOrderId) ||
      typeof input.customerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.customerId) ||
      typeof input.paymentMethod !== 'string' || !['COD', 'MOMO'].includes(input.paymentMethod) ||
      typeof input.orderTotal !== 'number' || !Number.isSafeInteger(input.orderTotal) || input.orderTotal < 0 ||
      !text(input.recipient, 120) || !text(input.phone, 32) || !text(input.addressText, 65535))
    throw new BadRequestException('Thông tin vận chuyển không hợp lệ.');
  return {
    salesOrderId: input.salesOrderId as string, customerId: input.customerId as string,
    recipient: (input.recipient as string).trim(), phone: (input.phone as string).trim(), addressText: (input.addressText as string).trim(),
    paymentMethod: input.paymentMethod as 'COD' | 'MOMO', orderTotal: input.orderTotal as number,
  };
}

export function parseUpdateShipmentStatus(value: unknown): UpdateShipmentStatusInput {
  const statuses = ['READY_TO_PICK', 'PICKED', 'DELIVERING', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'DELIVERED'];
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Thông tin trạng thái không hợp lệ.');
  const input = value as Record<string, unknown>;
  if (!['status', 'note'].every(key => key in input) || Object.keys(input).some(key => !['status', 'note', 'failureReason'].includes(key)) ||
      typeof input.status !== 'string' || !statuses.includes(input.status) ||
      (input.note !== null && input.note !== undefined && (typeof input.note !== 'string' || input.note.trim().length > 500)) ||
      (input.failureReason !== undefined && input.failureReason !== null && (typeof input.failureReason !== 'string' || input.failureReason.trim().length > 500)))
    throw new BadRequestException('Trạng thái hoặc ghi chú vận chuyển không hợp lệ.');
  const failureReason = typeof input.failureReason === 'string' ? input.failureReason.trim() || null : null;
  if (input.status === 'DELIVERY_FAILED' && !failureReason) throw new BadRequestException('Cáº§n nháº­p lÃ½ do giao tháº¥t báº¡i.');
  return { status: input.status as ShipmentStatus, note: typeof input.note === 'string' ? input.note.trim() || null : null, failureReason };
}

function text(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && !!value.trim() && (maxLength < 1000 ? value.length <= maxLength : Buffer.byteLength(value, 'utf8') <= maxLength);
}
