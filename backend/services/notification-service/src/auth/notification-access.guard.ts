import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { verifyGatewayIdentity } from '../../../../shared/gateway-assertion';

export interface NotificationViewer {
  userId: string;
  roles: string[];
}

export type NotificationRequest = Request & { notificationViewer?: NotificationViewer };

@Injectable()
export class NotificationAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<NotificationRequest>();
    const assertion = request.headers['x-gateway-assertion'];
    if (typeof assertion !== 'string') {
      throw new UnauthorizedException('Cần danh tính hợp lệ từ API Gateway.');
    }
    const identity = verifyGatewayIdentity(assertion);
    if (!identity) {
      throw new UnauthorizedException(
        'Danh tính từ API Gateway không hợp lệ hoặc đã hết hạn.',
      );
    }
    request.notificationViewer = { userId: identity.userId, roles: identity.roles };
    return true;
  }
}

export function requireViewer(request: Request): NotificationViewer {
  const viewer = (request as NotificationRequest).notificationViewer;
  if (!viewer) {
    throw new UnauthorizedException('Cần danh tính hợp lệ từ API Gateway.');
  }
  return viewer;
}
