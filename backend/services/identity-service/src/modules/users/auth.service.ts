import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import {
  DataSource,
  IsNull,
  type EntityManager,
  type Repository,
} from "typeorm";
import { RoleEntity } from "../roles/role.entity";
import { SessionEntity } from "../sessions/session.entity";
import { AuditLogEntity } from "./audit-log.entity";
import type { AuthContext, AccessClaims } from "./auth.types";
import type { GoogleLoginDto, LoginDto, RegisterDto } from "./auth.dto";
import { OtpService } from "../otp/otp.service";
import {
  accessTokenSecret,
  signAccessToken,
  verifyAccessToken,
} from "./auth-token";
import { hashPassword, validatePassword, verifyPassword } from "./password";
import { UserEntity } from "./user.entity";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  refreshCookie: string;
  user: Record<string, unknown>;
}

function normalizedEmail(value: unknown): string {
  if (typeof value !== "string")
    throw new BadRequestException("Email không hợp lệ.");
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new BadRequestException("Email không hợp lệ.");
  return email;
}

function cleanDisplayName(value: unknown): string {
  if (typeof value !== "string")
    throw new BadRequestException("Tên hiển thị không hợp lệ.");
  const name = value.trim();
  if (!name || name.length > 120)
    throw new BadRequestException("Tên hiển thị phải có từ 1 đến 120 ký tự.");
  return name;
}

function refreshHash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function tokenTtl(envName: string, fallback: number, max: number): number {
  const raw = process.env[envName];
  const parsed = raw === undefined ? fallback : Number(raw);
  if (!Number.isInteger(parsed) || parsed < 60 || parsed > max)
    throw new Error(`${envName} must be between 60 and ${max} seconds.`);
  return parsed;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly accessTtl = tokenTtl(
    "ACCESS_TOKEN_TTL_SECONDS",
    ACCESS_TTL_SECONDS,
    60 * 60,
  );
  private readonly refreshTtl = tokenTtl(
    "REFRESH_TOKEN_TTL_SECONDS",
    REFRESH_TTL_SECONDS,
    30 * 24 * 60 * 60,
  );

  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
    private readonly dataSource: DataSource,
    private readonly otp: OtpService,
  ) {}

  async onModuleInit(): Promise<void> {
    const emailValue = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim();
    const passwordValue = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    accessTokenSecret();
    if (Boolean(emailValue) !== Boolean(passwordValue)) {
      throw new Error(
        "BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set together.",
      );
    }
    if (!emailValue || !passwordValue) return;
    const email = normalizedEmail(emailValue);
    validatePassword(passwordValue);

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(UserEntity);
      const existing = await repo.findOne({
        where: { email },
        relations: { roles: true },
      });
      if (existing) {
        if (!existing.roles.some((role) => role.id === "ADMIN")) {
          throw new Error(
            "Bootstrap email already belongs to a non-ADMIN account; it was not promoted.",
          );
        }
        return;
      }
      const adminRole = await manager
        .getRepository(RoleEntity)
        .findOne({ where: { id: "ADMIN" } });
      if (!adminRole)
        throw new Error("Identity migrations must run before ADMIN bootstrap.");
      const user = repo.create({
        id: randomUUID(),
        email,
        passwordHash: await hashPassword(passwordValue),
        displayName: "Quản trị viên",
        isActive: true,
        authVersion: 1,
        mustChangePassword: true,
        roles: [adminRole],
      });
      await repo.save(user);
      await manager.getRepository(AuditLogEntity).save({
        id: randomUUID(),
        actorId: user.id,
        action: "IDENTITY_BOOTSTRAP_ADMIN",
        entityType: "user",
        entityId: user.id,
        result: "SUCCESS",
        correlationId: null,
        redactedDetail: { role: "ADMIN" },
      });
    });
  }

  async register(input: RegisterDto): Promise<AuthResult> {
    const email = normalizedEmail(input?.email);
    const displayName = cleanDisplayName(input?.displayName);
    validatePassword(input?.password);
    if (typeof input?.otp === "string" && input.otp.trim()) {
      await this.otp.verify(email, "REGISTER", input.otp.trim());
    }
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      if (await users.findOne({ where: { email } }))
        throw new ConflictException("Email này đã được sử dụng.");
      const role = await manager
        .getRepository(RoleEntity)
        .findOne({ where: { id: "CUSTOMER" } });
      if (!role)
        throw new Error("Identity migrations must run before registration.");
      const user = users.create({
        id: randomUUID(),
        email,
        passwordHash: await hashPassword(input.password),
        displayName,
        isActive: true,
        authVersion: 1,
        mustChangePassword: false,
        roles: [role],
      });
      await users.save(user);
      await manager.getRepository(AuditLogEntity).save({
        id: randomUUID(),
        actorId: user.id,
        action: "IDENTITY_REGISTER",
        entityType: "user",
        entityId: user.id,
        result: "SUCCESS",
        correlationId: null,
        redactedDetail: { role: "CUSTOMER" },
      });
      return this.createSession(manager, user, null);
    });
  }

  async login(input: LoginDto): Promise<AuthResult> {
    const email = normalizedEmail(input?.email);
    if (typeof input?.password !== "string" || input.password.length > 128)
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng.");
    const user = await this.users
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .leftJoinAndSelect("user.roles", "role")
      .where("user.email = :email", { email })
      .getOne();
    if (
      !user ||
      !user.isActive ||
      !(await verifyPassword(input.password, user.passwordHash))
    ) {
      await this.audit(null, "IDENTITY_LOGIN", user?.id ?? null, "FAILED");
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng.");
    }
    if (typeof input?.otp === "string" && input.otp.trim()) {
      await this.otp.verify(email, "LOGIN", input.otp.trim());
    }
    return this.dataSource.transaction(async (manager) => {
      await this.audit(user.id, "IDENTITY_LOGIN", user.id, "SUCCESS", manager);
      return this.createSession(manager, user, null);
    });
  }

  // Đăng nhập/đăng ký bằng Google: xác minh ID token (hoặc chế độ demo) rồi tự tạo tài khoản CUSTOMER.
  async loginWithGoogle(input: GoogleLoginDto): Promise<AuthResult> {
    const profile = await this.resolveGoogleProfile(input);
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      const existing = await users.findOne({
        where: { email: profile.email },
        relations: { roles: true },
      });
      if (existing) {
        if (!existing.isActive)
          throw new UnauthorizedException("Tài khoản đã bị khoá.");
        await this.audit(
          existing.id,
          "IDENTITY_LOGIN_GOOGLE",
          existing.id,
          "SUCCESS",
          manager,
        );
        return this.createSession(manager, existing, null);
      }
      const role = await manager
        .getRepository(RoleEntity)
        .findOne({ where: { id: "CUSTOMER" } });
      if (!role)
        throw new Error(
          "Identity migrations must run before Google registration.",
        );
      const user = users.create({
        id: randomUUID(),
        email: profile.email,
        // Tài khoản Google dùng mật khẩu ngẫu nhiên vì xác thực qua Google.
        passwordHash: await hashPassword(randomBytes(32).toString("base64url")),
        displayName: profile.displayName,
        isActive: true,
        authVersion: 1,
        mustChangePassword: false,
        roles: [role],
      });
      await users.save(user);
      await this.audit(
        user.id,
        "IDENTITY_REGISTER_GOOGLE",
        user.id,
        "SUCCESS",
        manager,
      );
      return this.createSession(manager, user, null);
    });
  }

  private async resolveGoogleProfile(
    input: GoogleLoginDto,
  ): Promise<{ email: string; displayName: string }> {
    const idToken =
      typeof input?.idToken === "string" ? input.idToken.trim() : "";
    if (idToken) {
      const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
      const url = new URL("https://oauth2.googleapis.com/tokeninfo");
      url.searchParams.set("id_token", idToken);
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
      if (!response || !response.ok)
        throw new UnauthorizedException(
          "Không xác minh được Google ID Token.",
        );
      const payload = (await response
        .json()
        .catch(() => null)) as Record<string, unknown> | null;
      if (!payload) throw new UnauthorizedException("Google trả dữ liệu không hợp lệ.");
      if (clientId && payload.aud !== clientId)
        throw new UnauthorizedException(
          "Google ID Token không thuộc ứng dụng này.",
        );
      const emailValue = typeof payload.email === "string" ? payload.email : "";
      const verified =
        payload.email_verified === true || payload.email_verified === "true";
      if (!emailValue || !verified)
        throw new UnauthorizedException(
          "Tài khoản Google chưa xác minh email.",
        );
      const name =
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name
          : emailValue.split("@")[0];
      return {
        email: normalizedEmail(emailValue),
        displayName: cleanDisplayName(name),
      };
    }

    if (process.env.GOOGLE_CLIENT_ID?.trim()) {
      throw new BadRequestException(
        "Thiếu Google ID Token. Hãy đăng nhập bằng Google trên giao diện.",
      );
    }
    // Chế độ demo khi chưa cấu hình GOOGLE_CLIENT_ID: cho phép đăng nhập bằng email Google.
    const email = normalizedEmail(input?.email);
    const displayName = cleanDisplayName(
      typeof input?.displayName === "string" && input.displayName.trim()
        ? input.displayName
        : email.split("@")[0],
    );
    return { email, displayName };
  }

  async refresh(cookieValue: string): Promise<AuthResult> {
    const [sessionId] = cookieValue.split(".", 1);
    if (!sessionId)
      throw new UnauthorizedException("Refresh session không hợp lệ.");
    return this.dataSource.transaction(async (manager) => {
      const sessions = manager.getRepository(SessionEntity);
      const previous = await sessions
        .createQueryBuilder("session")
        .addSelect("session.refreshHash")
        .setLock("pessimistic_write")
        .where("session.id = :id", { id: sessionId })
        .getOne();
      if (
        !previous ||
        previous.revokedAt ||
        previous.expiresAt <= new Date() ||
        previous.refreshHash !== refreshHash(cookieValue)
      ) {
        throw new UnauthorizedException(
          "Refresh session không hợp lệ hoặc đã hết hạn.",
        );
      }
      const user = await manager
        .getRepository(UserEntity)
        .findOne({
          where: { id: previous.userId },
          relations: { roles: true },
        });
      if (
        !user ||
        !user.isActive ||
        previous.authVersion !== user.authVersion
      ) {
        throw new UnauthorizedException(
          "Tài khoản không hoạt động hoặc session đã bị thu hồi.",
        );
      }
      previous.revokedAt = new Date();
      await sessions.save(previous);
      const result = await this.createSession(manager, user, previous.id);
      await this.audit(
        user.id,
        "IDENTITY_REFRESH",
        user.id,
        "SUCCESS",
        manager,
      );
      return result;
    });
  }

  async logout(auth: AuthContext): Promise<void> {
    await this.sessions.update(
      { id: auth.sessionId, userId: auth.userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    await this.audit(auth.userId, "IDENTITY_LOGOUT", auth.userId, "SUCCESS");
  }

  async changePassword(
    auth: AuthContext,
    currentPassword: string,
    newPassword: string,
    otp?: string,
  ): Promise<void> {
    validatePassword(newPassword);
    if (typeof currentPassword !== "string" || currentPassword.length > 128)
      throw new UnauthorizedException("Mật khẩu hiện tại không đúng.");
    await this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(UserEntity);
      const user = await userRepo
        .createQueryBuilder("user")
        .addSelect("user.passwordHash")
        .setLock("pessimistic_write")
        .where("user.id = :id", { id: auth.userId })
        .getOne();
      if (!user || !(await verifyPassword(currentPassword, user.passwordHash)))
        throw new UnauthorizedException("Mật khẩu hiện tại không đúng.");
      if (typeof otp === "string" && otp.trim()) {
        await this.otp.verify(user.email, "CHANGE_PASSWORD", otp.trim());
      }
      user.passwordHash = await hashPassword(newPassword);
      user.mustChangePassword = false;
      await userRepo.save(user);
      await manager
        .getRepository(SessionEntity)
        .createQueryBuilder()
        .update()
        .set({ revokedAt: new Date() })
        .where(
          "user_id = :userId AND id <> :sessionId AND revoked_at IS NULL",
          { userId: auth.userId, sessionId: auth.sessionId },
        )
        .execute();
      await this.audit(
        auth.userId,
        "IDENTITY_CHANGE_PASSWORD",
        auth.userId,
        "SUCCESS",
        manager,
      );
    });
  }

  async updateDisplayName(
    auth: AuthContext,
    value: unknown,
  ): Promise<Record<string, unknown>> {
    const displayName = cleanDisplayName(value);
    await this.users.update(
      { id: auth.userId, isActive: true },
      { displayName },
    );
    const user = await this.users.findOne({
      where: { id: auth.userId },
      relations: { roles: true },
    });
    if (!user) throw new UnauthorizedException();
    return this.publicUser(user);
  }

  async getCurrentUser(auth: AuthContext): Promise<Record<string, unknown>> {
    const user = await this.users.findOne({
      where: { id: auth.userId },
      relations: { roles: true },
    });
    if (!user || !user.isActive) throw new UnauthorizedException();
    return this.publicUser(user);
  }

  async introspect(
    token: string,
  ): Promise<{
    userId: string;
    roles: string[];
    sessionId: string;
    displayName: string;
    mustChangePassword: boolean;
  }> {
    const claims = verifyAccessToken(token);
    if (!claims) throw new UnauthorizedException();
    const [user, session] = await Promise.all([
      this.users.findOne({
        where: { id: claims.sub },
        relations: { roles: true },
      }),
      this.sessions.findOne({ where: { id: claims.sid, userId: claims.sub } }),
    ]);
    if (
      !user ||
      !user.isActive ||
      !session ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      user.authVersion !== claims.ver ||
      session.authVersion !== claims.ver
    ) {
      throw new UnauthorizedException();
    }
    return {
      userId: user.id,
      roles: user.roles.map((role) => role.id),
      sessionId: session.id,
      displayName: user.displayName,
      mustChangePassword: user.mustChangePassword,
    };
  }

  publicUser(user: UserEntity): Record<string, unknown> {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      roles: user.roles?.map((role) => role.id) ?? [],
    };
  }

  async createSession(
    manager: EntityManager,
    user: UserEntity,
    rotatedFrom: string | null,
  ): Promise<AuthResult> {
    const now = Math.floor(Date.now() / 1000);
    const id = randomUUID();
    const refreshCookie = `${id}.${randomBytes(32).toString("base64url")}`;
    const session = manager.getRepository(SessionEntity).create({
      id,
      userId: user.id,
      refreshHash: refreshHash(refreshCookie),
      expiresAt: new Date((now + this.refreshTtl) * 1000),
      revokedAt: null,
      rotatedFrom,
      authVersion: user.authVersion,
    });
    await manager.getRepository(SessionEntity).save(session);
    const claims: AccessClaims = {
      sub: user.id,
      sid: id,
      ver: user.authVersion,
      iat: now,
      exp: now + this.accessTtl,
    };
    accessTokenSecret();
    return {
      accessToken: signAccessToken(claims),
      expiresIn: this.accessTtl,
      refreshExpiresIn: this.refreshTtl,
      refreshCookie,
      user: this.publicUser(user),
    };
  }

  async audit(
    actorId: string | null,
    action: string,
    entityId: string | null,
    result: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repository =
      manager?.getRepository(AuditLogEntity) ??
      this.dataSource.getRepository(AuditLogEntity);
    await repository.save({
      id: randomUUID(),
      actorId,
      action,
      entityType: "user",
      entityId,
      result,
      correlationId: null,
      redactedDetail: null,
    });
  }
}
