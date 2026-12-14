import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Từ chối khi thiếu header hoặc khi INTERNAL_SERVICE_TOKEN chưa được cấu hình. */
@Injectable()
export class InternalTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.INTERNAL_SERVICE_TOKEN;
    const header = context.switchToHttp().getRequest().headers?.['x-internal-token'];
    const given = Array.isArray(header) ? header[0] : header;
    if (!expected || typeof given !== 'string' || !timingSafeEqual(digest(given), digest(expected))) {
      throw new UnauthorizedException('Sai hoặc thiếu x-internal-token.');
    }
    return true;
  }
}
