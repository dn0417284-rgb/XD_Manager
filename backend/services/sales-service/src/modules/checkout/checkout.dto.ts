import { BadRequestException } from '@nestjs/common';
import { normalizeCode } from '../coupons/coupons.dto';

export interface CreateQuoteDto {
  addressId: string;
  couponCode?: string;
}

export function parseCreateQuote(body: unknown): CreateQuoteDto {
  const input = (body ?? {}) as { addressId?: unknown; couponCode?: unknown };
  const addressId = typeof input.addressId === 'string' ? input.addressId.trim() : '';
  // Chỉ cho ký tự an toàn vì addressId được đưa vào đường dẫn gọi customer-service.
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(addressId)) {
    throw new BadRequestException('addressId không hợp lệ.');
  }
  // Chuỗi rỗng coi như không nhập mã.
  const rawCode = typeof input.couponCode === 'string' ? input.couponCode.trim() : input.couponCode;
  if (rawCode === undefined || rawCode === null || rawCode === '') return { addressId };
  return { addressId, couponCode: normalizeCode(rawCode) };
}
