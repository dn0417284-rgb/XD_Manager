import { BadRequestException } from '@nestjs/common';
import type { CouponStatus, CouponType } from './coupon.entity';

export interface CreateCouponDto {
  code: string;
  name: string;
  type: CouponType;
  value: string;
  maxDiscount: string | null;
  minEligibleSubtotal: string;
  startsAt: Date;
  endsAt: Date;
  totalLimit: number | null;
  perCustomerLimit: number;
}

export interface UpdateCouponDto {
  expectedVersion: number;
  name?: string;
  status?: CouponStatus;
  startsAt?: Date;
  endsAt?: Date;
  totalLimit?: number | null;
  perCustomerLimit?: number;
}

type Body = Record<string, unknown>;

function fail(message: string): never {
  throw new BadRequestException(message);
}

export function normalizeCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^[A-Z0-9_-]{3,50}$/.test(code)) fail('Mã gồm 3-50 ký tự A-Z, 0-9, "_" hoặc "-".');
  return code;
}

function money(value: unknown, field: string): string {
  const text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  if (typeof text !== 'string' || !/^\d{1,18}$/.test(text)) fail(`${field} phải là số tiền nguyên không âm.`);
  return BigInt(text as string).toString();
}

function count(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 2147483647) {
    fail(`${field} phải là số nguyên dương.`);
  }
  return value as number;
}

function date(value: unknown, field: string): Date {
  // Bắt buộc ghi múi giờ để không lệch 7 tiếng.
  if (typeof value !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(value) || Number.isNaN(Date.parse(value))) {
    fail(`${field} phải là ISO 8601 có múi giờ.`);
  }
  return new Date(value as string);
}

function title(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 255) fail('name phải có 1-255 ký tự.');
  return name;
}

export function parseCreateCoupon(body: unknown): CreateCouponDto {
  const input = (body ?? {}) as Body;
  const type = input.type;
  if (type !== 'PERCENT' && type !== 'FIXED') fail('type phải là PERCENT hoặc FIXED.');
  const value = money(input.value, 'value');
  if (value === '0' || (type === 'PERCENT' && BigInt(value) > 100n)) fail('value không hợp lệ.');
  const startsAt = date(input.startsAt, 'startsAt');
  const endsAt = date(input.endsAt, 'endsAt');
  if (endsAt <= startsAt) fail('endsAt phải sau startsAt.');
  return {
    code: normalizeCode(input.code),
    name: title(input.name),
    type: type as CouponType,
    value,
    maxDiscount: input.maxDiscount == null ? null : money(input.maxDiscount, 'maxDiscount'),
    minEligibleSubtotal: money(input.minEligibleSubtotal ?? 0, 'minEligibleSubtotal'),
    startsAt,
    endsAt,
    totalLimit: input.totalLimit == null ? null : count(input.totalLimit, 'totalLimit'),
    perCustomerLimit: count(input.perCustomerLimit ?? 1, 'perCustomerLimit'),
  };
}

export function parseUpdateCoupon(body: unknown): UpdateCouponDto {
  const input = (body ?? {}) as Body;
  const allowed = ['expectedVersion', 'name', 'status', 'startsAt', 'endsAt', 'totalLimit', 'perCustomerLimit'];
  const unknown = Object.keys(input).filter((key) => !allowed.includes(key));
  if (unknown.length) fail(`Không được sửa: ${unknown.join(', ')}.`);

  const dto: UpdateCouponDto = { expectedVersion: count(input.expectedVersion, 'expectedVersion') };
  if (input.name !== undefined) dto.name = title(input.name);
  if (input.status !== undefined) {
    if (input.status !== 'ACTIVE' && input.status !== 'INACTIVE') fail('status phải là ACTIVE hoặc INACTIVE.');
    dto.status = input.status as CouponStatus;
  }
  if (input.startsAt !== undefined) dto.startsAt = date(input.startsAt, 'startsAt');
  if (input.endsAt !== undefined) dto.endsAt = date(input.endsAt, 'endsAt');
  if (input.totalLimit !== undefined) {
    dto.totalLimit = input.totalLimit === null ? null : count(input.totalLimit, 'totalLimit');
  }
  if (input.perCustomerLimit !== undefined) dto.perCustomerLimit = count(input.perCustomerLimit, 'perCustomerLimit');
  if (Object.keys(dto).length === 1) fail('Không có gì để cập nhật.');
  return dto;
}
