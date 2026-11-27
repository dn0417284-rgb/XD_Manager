import { CanActivate, ExecutionContext, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

@Injectable()
export class ShippingAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.SHIPPING_API_TOKEN;
    if (!expected || expected.length < 16) throw new ServiceUnavailableException('Cần cấu hình SHIPPING_API_TOKEN tối thiểu 16 ký tự.');
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization ?? '';
    const supplied = header.startsWith('Bearer ') ? header.slice(7) : '';
    const a = Buffer.from(expected), b = Buffer.from(supplied);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException('Token Shipping không hợp lệ.');
    return true;
  }
}
