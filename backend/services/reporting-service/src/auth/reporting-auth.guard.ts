import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { verifyGatewayIdentity } from "../../../../shared/gateway-assertion";
import type { Request } from "express";

type ReportingRequest = Request & {
  reportingUser?: { userId: string; roles: string[] };
};

@Injectable()
export class ReportingAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ReportingRequest>();
    const assertion = request.headers["x-gateway-assertion"];
    if (typeof assertion !== "string")
      throw new UnauthorizedException("Danh tính từ API Gateway không hợp lệ.");
    const identity = verifyGatewayIdentity(assertion);
    if (!identity)
      throw new UnauthorizedException(
        "Danh tính từ API Gateway không hợp lệ hoặc đã hết hạn.",
      );
    if (!identity.roles.some((role) => role === "OWNER" || role === "ADMIN")) {
      throw new ForbiddenException(
        "Chỉ ADMIN hoặc OWNER được xem báo cáo kinh doanh.",
      );
    }
    request.reportingUser = { userId: identity.userId, roles: identity.roles };
    return true;
  }
}
