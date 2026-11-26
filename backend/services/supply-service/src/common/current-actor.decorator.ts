import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Danh tính người gọi cho audit/created_by.
 * Auth đầy đủ (Bearer token, role) chưa thuộc phạm vi service này; gateway/identity
 * chuyển tiếp header đã xác thực. Không tin userId do client tự khai cho nghiệp vụ.
 */
export interface ActorContext {
  readonly id: string | null;
  readonly role: string | null;
}

function firstHeader(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value ?? null;
}

export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ActorContext => {
    const request = context.switchToHttp().getRequest<Request>();
    return {
      id: firstHeader(request.headers['x-actor-id']),
      role: firstHeader(request.headers['x-actor-role']),
    };
  },
);
