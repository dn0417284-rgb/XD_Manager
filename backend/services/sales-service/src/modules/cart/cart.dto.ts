import { BadRequestException } from '@nestjs/common';

export const MAX_QUANTITY = 1000;
export const MAX_LINES = 50;

export interface PutCartItemDto {
  quantity: number;
  expectedVersion?: number;
}

function parseQuantity(value: unknown): number {
  if (typeof value !== 'number' || !(value > 0) || value > MAX_QUANTITY ||
      Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6 || Math.round(value * 1000) < 1) {
    throw new BadRequestException(`Số lượng phải từ 0.001 đến ${MAX_QUANTITY}, tối đa 3 chữ số thập phân.`);
  }
  return value;
}

export function parsePutCartItem(body: unknown): PutCartItemDto {
  const input = body as { quantity?: unknown; expectedVersion?: unknown } | null;
  const quantity = parseQuantity(input?.quantity);
  const expectedVersion = input?.expectedVersion;
  if (expectedVersion === undefined) return { quantity };
  if (typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 1) {
    throw new BadRequestException('expectedVersion không hợp lệ.');
  }
  return { quantity, expectedVersion };
}
