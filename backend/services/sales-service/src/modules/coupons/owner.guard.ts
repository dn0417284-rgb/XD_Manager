import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

/** Mặc định từ chối. Cần lớp xác thực gán request.user = { id, role }. */
@Injectable()
export class OwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest();
    if (user?.role !== 'OWNER' || !user.id) throw new ForbiddenException('Chỉ OWNER được thực hiện.');
    return true;
  }
}
