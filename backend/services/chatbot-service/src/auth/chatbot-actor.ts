import type { Request } from "express";
import { verifyGatewayIdentity } from "../../../../shared/gateway-assertion";

// Phạm vi trả lời của chatbot, suy ra từ vai trò của người đang trò chuyện.
export type ChatScope = "CUSTOMER" | "OPERATIONS" | "ADMIN";

export interface ChatActor {
  userId: string | null;
  sessionId: string | null;
  roles: string[];
  anonymous: boolean;
  scope: ChatScope;
}

// Suy ra phạm vi: OWNER/WAREHOUSE -> vận hành; ADMIN (không kèm vận hành) -> kỹ thuật; còn lại -> khách hàng.
export function scopeFor(roles: string[]): ChatScope {
  if (roles.some((role) => role === "OWNER" || role === "WAREHOUSE"))
    return "OPERATIONS";
  if (roles.some((role) => role === "ADMIN")) return "ADMIN";
  return "CUSTOMER";
}

// Lấy danh tính người trò chuyện từ header do API Gateway gắn vào (hỗ trợ cả khách vãng lai).
export function resolveChatActor(request: Request): ChatActor {
  let userId: string | null = null;
  let sessionId: string | null = null;
  let roles: string[] = [];

  const assertion = request.headers["x-gateway-assertion"];
  if (typeof assertion === "string") {
    const identity = verifyGatewayIdentity(assertion);
    if (identity) {
      userId = identity.userId;
      sessionId = identity.sessionId;
      roles = identity.roles;
    }
  }

  if (!userId) {
    const headerUser = request.headers["x-authenticated-user-id"];
    if (typeof headerUser === "string" && headerUser) {
      userId = headerUser;
      const headerRoles = request.headers["x-authenticated-roles"];
      roles =
        typeof headerRoles === "string"
          ? headerRoles.split(",").filter(Boolean)
          : [];
    }
  }

  return {
    userId,
    sessionId,
    roles,
    anonymous: !userId,
    scope: scopeFor(roles),
  };
}
