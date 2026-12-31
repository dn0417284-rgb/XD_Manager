import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { verifyGatewayIdentity, type GatewayIdentity } from '../../../../shared/gateway-assertion';

export type SalesAuthenticatedRequest = Request & { gatewayIdentity?: GatewayIdentity };

const SALES_ROLES = 'sales:roles';
export const SalesRoles = (...roles: string[]) => SetMetadata(SALES_ROLES, roles);

function isInternalRequest(request: Request): boolean {
  const expected = process.env.INTERNAL_SHARED_SECRET ?? '';
  const supplied = request.headers['x-internal-secret'];
  if (!expected || typeof supplied !== 'string') return false;
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes);
}

@Injectable()
export class SalesAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<SalesAuthenticatedRequest>();
    const allowed = this.reflector.getAllAndOverride<string[]>(SALES_ROLES, [context.getHandler(), context.getClass()]) ?? [];
    if (allowed.includes('INTERNAL') && isInternalRequest(request)) return true;

    const assertion = request.headers['x-gateway-assertion'];
    if (typeof assertion !== 'string') throw new UnauthorizedException('Cần danh tính hợp lệ từ API Gateway.');
    const identity = verifyGatewayIdentity(assertion);
    if (!identity) throw new UnauthorizedException('Danh tính từ API Gateway không hợp lệ hoặc đã hết hạn.');
    if (!identity.roles.some((role) => allowed.includes(role))) {
      throw new ForbiddenException('Vai trò hiện tại không được phép thực hiện thao tác này.');
    }
    request.gatewayIdentity = identity;
    return true;
  }
}
