import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { INTERNAL_SECRET_HEADER } from '../../../../shared/internal-auth';
import { BusinessException, ErrorCodes } from './api-error';

/**
 * Chính sách biên cho /internal/v1: chỉ dịch vụ nội bộ hợp lệ mới được gọi.
 * Khi cấu hình INTERNAL_SHARED_SECRET thì bắt buộc header x-internal-secret khớp;
 * nếu chưa cấu hình (dev) thì bỏ qua để thuận tiện chạy cục bộ.
 */
@Injectable()
export class InternalSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = process.env.INTERNAL_SHARED_SECRET;
    if (!secret) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    const raw = request.headers[INTERNAL_SECRET_HEADER];
    const provided = Array.isArray(raw) ? raw[0] : raw;
    if (provided !== secret) {
      throw new BusinessException(
        ErrorCodes.UNAUTHENTICATED,
        'Yêu cầu nội bộ không hợp lệ.',
        401,
      );
    }
    return true;
  }
}
