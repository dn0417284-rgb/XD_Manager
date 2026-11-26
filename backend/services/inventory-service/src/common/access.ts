import { HttpStatus } from '@nestjs/common';
import { BusinessException, ErrorCodes } from './api-error';
import type { ActorContext } from './current-actor.decorator';

/** Bốn vai trò theo docs/02; Gateway/Identity chuyển tiếp đã xác thực. */
export const RoleCodes = {
  ADMIN: 'ADMIN',
  OWNER: 'OWNER',
  WAREHOUSE: 'WAREHOUSE',
  CUSTOMER: 'CUSTOMER',
} as const;

export type RoleCode = (typeof RoleCodes)[keyof typeof RoleCodes];

/**
 * Kiểm tra quyền theo danh tính gateway chuyển tiếp.
 * Auth đầy đủ ngoài phạm vi service: khi vai trò không được cung cấp (gọi trực tiếp
 * lúc phát triển) thì bỏ qua; khi có vai trò nhưng không nằm trong danh sách cho phép
 * thì trả 403.
 */
export function requireRole(actor: ActorContext, allowed: readonly RoleCode[]): void {
  if (!actor.role) {
    return;
  }
  if (!allowed.includes(actor.role as RoleCode)) {
    throw new BusinessException(
      ErrorCodes.FORBIDDEN,
      'Bạn không có quyền thực hiện thao tác này.',
      HttpStatus.FORBIDDEN,
    );
  }
}
