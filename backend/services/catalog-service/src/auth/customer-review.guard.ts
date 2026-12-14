import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import {
  verifyGatewayIdentity,
  type GatewayIdentity,
} from "../../../../shared/gateway-assertion";

export type ReviewRequest = Request & { reviewIdentity?: GatewayIdentity };

@Injectable()
export class CustomerReviewGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ReviewRequest>();
    const assertion = request.headers["x-gateway-assertion"];
    const identity =
      typeof assertion === "string" ? verifyGatewayIdentity(assertion) : null;
    if (!identity)
      throw new UnauthorizedException("Cần đăng nhập để tiếp tục.");
    if (!identity.roles.includes("CUSTOMER"))
      throw new ForbiddenException(
        "Chỉ khách hàng mới được đánh giá sản phẩm.",
      );
    request.reviewIdentity = identity;
    return true;
  }
}
