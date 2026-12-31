import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { verifyGatewayIdentity } from "../../../../shared/gateway-assertion";
import type { CustomerAuthenticatedRequest } from "./customer-auth.types";

@Injectable()
export class CustomerAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<CustomerAuthenticatedRequest>();
    const assertion = request.headers["x-gateway-assertion"];
    if (typeof assertion !== "string")
      throw new UnauthorizedException("Danh tính từ API Gateway không hợp lệ.");
    const identity = verifyGatewayIdentity(assertion);
    if (!identity)
      throw new UnauthorizedException(
        "Danh tính từ API Gateway không hợp lệ hoặc đã hết hạn.",
      );
    if (typeof identity.displayName !== "string")
      throw new UnauthorizedException("Assertion không chứa tên tài khoản.");
    request.auth = {
      userId: identity.userId,
      sessionId: identity.sessionId,
      roles: identity.roles,
      displayName: identity.displayName,
    };
    return true;
  }
}
