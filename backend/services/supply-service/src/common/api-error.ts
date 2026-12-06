import { HttpException, HttpStatus } from '@nestjs/common';

/** Mã lỗi nghiệp vụ dùng trong hợp đồng API (docs/06-hop-dong-api.md). */
export const ErrorCodes = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  FORBIDDEN: 'FORBIDDEN',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  SUPPLIER_CODE_CONFLICT: 'SUPPLIER_CODE_CONFLICT',
  RECEIPT_CODE_CONFLICT: 'RECEIPT_CODE_CONFLICT',
  RECEIPT_STATE_CONFLICT: 'RECEIPT_STATE_CONFLICT',
  RECEIPT_EMPTY: 'RECEIPT_EMPTY',
  RECEIPT_ITEM_NOT_FOUND: 'RECEIPT_ITEM_NOT_FOUND',
  VERSION_CONFLICT: 'VERSION_CONFLICT',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  OPERATION_PENDING: 'OPERATION_PENDING',
  INVENTORY_APPLY_FAILED: 'INVENTORY_APPLY_FAILED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

export interface BusinessErrorPayload {
  readonly code: string;
  readonly message: string;
  readonly fields?: Record<string, string>;
  readonly retryable: boolean;
}

/** Lỗi nghiệp vụ có mã, thông điệp tiếng Việt và cờ retryable rõ ràng. */
export class BusinessException extends HttpException {
  constructor(
    code: ErrorCode | string,
    message: string,
    status: HttpStatus = HttpStatus.CONFLICT,
    retryable = false,
    fields?: Record<string, string>,
  ) {
    const payload: BusinessErrorPayload = { code, message, retryable, ...(fields ? { fields } : {}) };
    super(payload, status);
  }
}

export function notFound(message: string): BusinessException {
  return new BusinessException(ErrorCodes.NOT_FOUND, message, HttpStatus.NOT_FOUND);
}

export function conflict(
  code: ErrorCode,
  message: string,
  retryable = false,
): BusinessException {
  return new BusinessException(code, message, HttpStatus.CONFLICT, retryable);
}

export function unprocessable(code: ErrorCode, message: string): BusinessException {
  return new BusinessException(code, message, HttpStatus.UNPROCESSABLE_ENTITY);
}
