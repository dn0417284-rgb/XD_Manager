import { BadRequestException } from "@nestjs/common";
export function text(value: unknown, name: string, max = 200): string {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new BadRequestException(`${name} không hợp lệ.`);
  return value.trim();
}
export function money(
  value: unknown,
  name = "amount",
  allowZero = false,
): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < (allowZero ? 0 : 1) ||
    value > 1_000_000_000
  )
    throw new BadRequestException(`${name} phải là số nguyên VND hợp lệ.`);
  return value;
}
export function body(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Body phải là object.");
  return value as Record<string, unknown>;
}
