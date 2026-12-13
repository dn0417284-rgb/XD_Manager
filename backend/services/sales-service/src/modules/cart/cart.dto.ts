import { BadRequestException } from '@nestjs/common';

export interface SetCartItemDto { quantity: number }

export function parseSetCartItem(value: unknown): SetCartItemDto {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Thông tin giỏ hàng không hợp lệ.');
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== 1 || !Number.isInteger(body.quantity) || (body.quantity as number) < 1 || (body.quantity as number) > 1000)
    throw new BadRequestException('Số lượng sản phẩm phải là số nguyên từ 1 đến 1.000.');
  return { quantity: body.quantity as number };
}

export function parseCartProductId(value: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(value)) throw new BadRequestException('Mã sản phẩm không hợp lệ.');
  return value;
}
