import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import type { Actor } from "./payment.types";
import { verifyGatewayIdentity } from "../../../shared/gateway-assertion";

export type PaymentRequest = Request & { actor: Actor };
function equal(a: string, b: string) {
  return (
    a.length > 0 &&
    Buffer.byteLength(a) === Buffer.byteLength(b) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
@Injectable()
export class PaymentAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<PaymentRequest>();
    const assertion = req.headers["x-gateway-assertion"];
    if (typeof assertion === "string") {
      const identity = verifyGatewayIdentity(assertion);
      if (!identity)
        throw new UnauthorizedException("Danh tính Gateway không hợp lệ.");
      const role = identity.roles.includes("CUSTOMER")
        ? "CUSTOMER"
        : identity.roles.includes("OWNER")
          ? "OWNER"
          : undefined;
      if (!role)
        throw new ForbiddenException("Vai trò không hỗ trợ thanh toán.");
      req.actor = { id: identity.userId, role };
      return true;
    }
    const expected = process.env.INTERNAL_SHARED_SECRET ?? "";
    const supplied = req.headers["x-internal-secret"];
    if (!expected || typeof supplied !== "string" || !equal(expected, supplied))
      throw new UnauthorizedException(
        "Cần danh tính hợp lệ từ Gateway hoặc dịch vụ nội bộ.",
      );
    req.actor = { id: "sales-service", role: "INTERNAL" };
    return true;
  }
}
export function requireRole(actor: Actor, ...roles: Actor["role"][]) {
  if (!roles.includes(actor.role))
    throw new ForbiddenException("Không có quyền thực hiện thao tác.");
}
