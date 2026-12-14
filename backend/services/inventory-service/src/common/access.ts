import { HttpStatus } from "@nestjs/common";
import { BusinessException, ErrorCodes } from "./api-error";
import type { ActorContext } from "./current-actor.decorator";

export const RoleCodes = {
  ADMIN: "ADMIN",
  OWNER: "OWNER",
  WAREHOUSE: "WAREHOUSE",
  CUSTOMER: "CUSTOMER",
} as const;

export type RoleCode = (typeof RoleCodes)[keyof typeof RoleCodes];

export function requireRole(
  actor: ActorContext,
  allowed: readonly RoleCode[],
): void {
  const actorRoles = actor.roles ?? (actor.role ? [actor.role] : []);
  if (!actorRoles.some((role) => allowed.includes(role as RoleCode))) {
    throw new BusinessException(
      ErrorCodes.FORBIDDEN,
      "Bạn không có quyền thực hiện thao tác này.",
      HttpStatus.FORBIDDEN,
    );
  }
}
