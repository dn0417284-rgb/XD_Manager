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
import type { ActorContext } from "./current-actor.decorator";

const INVENTORY_ROLES = "inventory:roles";
export const InventoryRoles = (...roles: string[]) =>
  SetMetadata(INVENTORY_ROLES, roles);

type InventoryRequest = Request & { inventoryActor?: ActorContext };

@Injectable()
export class InventoryGatewayGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<InventoryRequest>();
    const assertion = request.headers["x-gateway-assertion"];
    if (typeof assertion !== "string")
      throw new UnauthorizedException("Cần danh tính hợp lệ từ API Gateway.");
    const identity = verifyGatewayIdentity(assertion);
    if (!identity)
      throw new UnauthorizedException(
        "Danh tính từ API Gateway không hợp lệ hoặc đã hết hạn.",
      );

    const required =
      this.reflector.getAllAndOverride<string[]>(INVENTORY_ROLES, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    if (
      required.length &&
      !identity.roles.some((role) => required.includes(role))
    ) {
      throw new ForbiddenException(
        "Vai trò hiện tại không được phép thực hiện thao tác này.",
      );
    }

    const selectedRole = request.headers["x-actor-role"];
    const role =
      typeof selectedRole === "string" && identity.roles.includes(selectedRole)
        ? selectedRole
        : (identity.roles[0] ?? null);
    request.inventoryActor = {
      id: identity.userId,
      role,
      roles: identity.roles,
    };
    return true;
  }
}
