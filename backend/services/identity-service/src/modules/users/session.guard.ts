import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { Repository } from "typeorm";
import { SessionEntity } from "../sessions/session.entity";
import { UserEntity } from "./user.entity";
import type { AuthenticatedRequest } from "./auth.types";
import { verifyAccessToken } from "./auth-token";

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const value = request.headers.authorization;
    const token = value?.startsWith("Bearer ") ? value.slice(7) : "";
    const claims = verifyAccessToken(token);
    if (!claims)
      throw new UnauthorizedException(
        "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.",
      );

    const [session, user] = await Promise.all([
      this.sessions.findOne({ where: { id: claims.sid, userId: claims.sub } }),
      this.users.findOne({
        where: { id: claims.sub },
        relations: { roles: true },
      }),
    ]);
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      !user ||
      !user.isActive ||
      user.authVersion !== claims.ver ||
      session.authVersion !== claims.ver
    )
      throw new UnauthorizedException(
        "Phiên đăng nhập không hợp lệ hoặc đã bị thu hồi.",
      );

    request.auth = {
      userId: user.id,
      sessionId: session.id,
      authVersion: user.authVersion,
      roles: user.roles.map((role) => role.id),
      displayName: user.displayName,
      mustChangePassword: user.mustChangePassword,
    };
    if (
      user.mustChangePassword &&
      ![
        "/v1/auth/change-password",
        "/v1/auth/logout",
        "/v1/me",
        "/internal/v1/auth/introspect",
      ].includes(request.path)
    )
      throw new ForbiddenException(
        "Bạn cần đổi mật khẩu tạm trước khi tiếp tục.",
      );
    return true;
  }
}
