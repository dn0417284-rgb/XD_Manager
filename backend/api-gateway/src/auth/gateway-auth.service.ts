import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { signGatewayIdentity } from "../../../shared/gateway-assertion";
import { serviceFetch, serviceOrigin } from "../../../shared/service-http";

export interface GatewayPrincipal {
  userId: string;
  sessionId: string;
  roles: string[];
  displayName: string;
  mustChangePassword: boolean;
}

export interface AuthRoutePolicy {
  service: string;
  authenticated?: boolean;
  // Cho phép cả khách vãng lai: nếu có Bearer hợp lệ thì gắn danh tính, nếu không thì coi là khách.
  optionalAuth?: boolean;
  roles?: string[];
}

@Injectable()
export class GatewayAuthService {
  async authorizeRequest(
    request: Request,
    route: AuthRoutePolicy,
    gatewayPath: string,
    headers: Headers,
  ): Promise<string | undefined> {
    if (!route.authenticated && !route.optionalAuth) return undefined;

    const authorization = request.headers.authorization;
    if (!authorization?.startsWith("Bearer ")) {
      if (route.optionalAuth) return undefined;
      throw new UnauthorizedException("Cần đăng nhập để tiếp tục.");
    }
    const identity = await this.authenticateBearer(authorization);
    const matchedRole = route.roles?.find((role) =>
      identity.roles.includes(role),
    );
    if (route.roles && !matchedRole)
      throw new ForbiddenException(
        "Vai trò hiện tại không được phép thực hiện thao tác này.",
      );
    if (
      identity.mustChangePassword &&
      !["/v1/auth/change-password", "/v1/auth/logout", "/v1/me"].includes(
        gatewayPath,
      )
    ) {
      throw new ForbiddenException(
        "Bạn cần đổi mật khẩu tạm trước khi tiếp tục.",
      );
    }

    headers.delete("x-authenticated-user-id");
    headers.delete("x-authenticated-roles");
    headers.set("x-authenticated-user-id", identity.userId);
    headers.set("x-authenticated-roles", identity.roles.join(","));
    if (route.roles && matchedRole) {
      headers.set("x-actor-id", identity.userId);
      headers.set("x-actor-role", matchedRole);
    }

    const assertionIdentity =
      route.service === "customer"
        ? identity
        : {
            userId: identity.userId,
            sessionId: identity.sessionId,
            roles: identity.roles,
          };
    headers.set("x-gateway-assertion", signGatewayIdentity(assertionIdentity));
    return identity.userId;
  }

  async authenticateBearer(authorization: string): Promise<GatewayPrincipal> {
    const target = new URL(
      "/internal/v1/auth/introspect",
      serviceOrigin("identity", 3001),
    );
    const result = await serviceFetch(target, {
      method: "GET",
      headers: { authorization },
    });
    if (result.status === 401 || result.status === 403) {
      throw new UnauthorizedException(
        "Phiên đăng nhập không hợp lệ hoặc đã bị thu hồi.",
      );
    }
    if (!result.ok)
      throw new BadGatewayException("Không thể xác minh phiên đăng nhập.");

    try {
      const identity = (await result.json()) as Partial<GatewayPrincipal>;
      if (
        typeof identity.userId !== "string" ||
        typeof identity.sessionId !== "string" ||
        typeof identity.displayName !== "string" ||
        !Array.isArray(identity.roles) ||
        identity.roles.some((role) => typeof role !== "string") ||
        typeof identity.mustChangePassword !== "boolean"
      )
        throw new Error("Invalid identity response");
      return identity as GatewayPrincipal;
    } catch {
      throw new BadGatewayException("Phản hồi xác thực nội bộ không hợp lệ.");
    }
  }
}
