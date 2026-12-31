import { CanActivate, ExecutionContext, ForbiddenException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { verifyGatewayIdentity, type GatewayIdentity } from '../../../../../shared/gateway-assertion';

export type ShipmentRequest = Request & { shipmentIdentity?: GatewayIdentity };

@Injectable()
export class ShipmentGatewayGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ShipmentRequest>();
    const token = request.headers['x-gateway-assertion'];
    const identity = typeof token === 'string' ? verifyGatewayIdentity(token) : null;
    if (!identity) throw new UnauthorizedException('Cần đăng nhập để tiếp tục.');
    request.shipmentIdentity = identity;
    return true;
  }
}

@Injectable()
export class ShipmentInternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const expected = Buffer.from(process.env.INTERNAL_SHARED_SECRET ?? '');
    const supplied = Buffer.from(typeof request.headers['x-internal-secret'] === 'string' ? request.headers['x-internal-secret'] as string : '');
    if (expected.length < 32) throw new ServiceUnavailableException('Chưa cấu hình INTERNAL_SHARED_SECRET cho Shipping.');
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new UnauthorizedException('Xác thực nội bộ không hợp lệ.');
    return true;
  }
}

export function requireShipmentRole(identity: GatewayIdentity, ...roles: string[]) {
  if (!identity.roles.some(role => roles.includes(role))) throw new ForbiddenException('Vai trò hiện tại không được phép thực hiện thao tác này.');
}
