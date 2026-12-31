import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { verifyGatewayIdentity } from "../../../../shared/gateway-assertion";

const CATALOG_ROLES = "catalog:roles";
export const CatalogRoles = (...roles: string[]) =>
  SetMetadata(CATALOG_ROLES, roles);

@Injectable()
export class CatalogAccessGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const allowed =
      this.reflector.getAllAndOverride<string[]>(CATALOG_ROLES, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const assertion = request.headers["x-gateway-assertion"];
    if (typeof assertion !== "string")
      throw new UnauthorizedException("Cần danh tính hợp lệ từ API Gateway.");
    const identity = verifyGatewayIdentity(assertion);
    if (!identity)
      throw new UnauthorizedException(
        "Danh tính từ API Gateway không hợp lệ hoặc đã hết hạn.",
      );
    if (!identity.roles.some((role) => allowed.includes(role)))
      throw new ForbiddenException("Chỉ OWNER được quản lý danh mục sản phẩm.");
    return true;
  }
}
