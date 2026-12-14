import { BadRequestException } from '@nestjs/common';

export const MAX_TEXT = 1000;

export interface CreateCancellationDto { reason: string }
export interface DecideCancellationDto { expectedVersion: number; note: string | null }

function text(value: unknown, field: string, required: boolean): string | null {
  if (value === undefined || value === null || value === '') {
    if (required) throw new BadRequestException(`${field} là bắt buộc.`);
    return null;
  }
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > MAX_TEXT) {
    throw new BadRequestException(`${field} phải có 1-${MAX_TEXT} ký tự.`);
  }
  return trimmed;
}

export function parseCreateCancellation(body: unknown): CreateCancellationDto {
  return { reason: text((body as any)?.reason, 'reason', true)! };
}

export function parseDecision(body: unknown, noteRequired: boolean): DecideCancellationDto {
  const input = (body ?? {}) as { expectedVersion?: unknown; note?: unknown };
  const version = input.expectedVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BadRequestException('expectedVersion không hợp lệ.');
  }
  return { expectedVersion: version, note: text(input.note, 'note', noteRequired) };
}
