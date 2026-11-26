import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type { Actor } from './payment.types';

export type PaymentRequest = Request & { actor: Actor };
function equal(a: string, b: string) {
  return a.length > 0 && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
@Injectable()
export class PaymentAuthGuard implements CanActivate {
  constructor() {
    if (process.env.NODE_ENV === 'production') throw new Error('Payment demo tokens are disabled in production; integrate Identity first.');
    const customers = JSON.parse(process.env.PAYMENT_CUSTOMER_TOKENS ?? '{}') as Record<string, unknown>;
    if (!customers || Array.isArray(customers) || typeof customers !== 'object' || Object.values(customers).some(v => typeof v !== 'string' || v.length < 16))
      throw new Error('PAYMENT_CUSTOMER_TOKENS must map customer IDs to tokens (minimum 16 characters).');
    const tokens = [process.env.PAYMENT_OWNER_TOKEN, process.env.PAYMENT_INTERNAL_TOKEN, ...Object.values(customers)];
    if (tokens.some(v => typeof v !== 'string' || v.length < 16) || new Set(tokens).size !== tokens.length)
      throw new Error('Configure distinct PAYMENT_OWNER_TOKEN, PAYMENT_INTERNAL_TOKEN and customer tokens (minimum 16 characters).');
  }
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<PaymentRequest>();
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const credentials: { token: string; id: string; role: Actor['role'] }[] = [
      { token: process.env.PAYMENT_OWNER_TOKEN ?? '', id: 'demo-owner', role: 'OWNER' },
      { token: process.env.PAYMENT_INTERNAL_TOKEN ?? '', id: 'internal', role: 'INTERNAL' },
      ...Object.entries(JSON.parse(process.env.PAYMENT_CUSTOMER_TOKENS ?? '{}') as Record<string, string>)
        .map(([id, value]) => ({ token: value, id, role: 'CUSTOMER' as const })),
    ];
    const actor = credentials.find(entry => equal(entry.token, token));
    if (!actor) throw new UnauthorizedException('Token demo không hợp lệ hoặc chưa được cấu hình.');
    req.actor = { id: actor.id, role: actor.role };
    return true;
  }
}
export function requireRole(actor: Actor, ...roles: Actor['role'][]) {
  if (!roles.includes(actor.role)) throw new ForbiddenException('Không có quyền thực hiện thao tác.');
}
