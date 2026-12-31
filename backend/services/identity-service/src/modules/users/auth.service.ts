import { OAuth2Client } from "google-auth-library";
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
import type { GoogleLoginDto, LoginDto, RegisterDto, UpdateMeDto } from "./auth.dto";
import { OtpService } from "../otp/otp.service";
import { PublicServiceUnavailableException } from "../../../../../shared/http-exception.filter";
import {
  accessTokenSecret,
  signAccessToken,
  verifyAccessToken,
} from "./auth-token";
import { hashPassword, validatePassword, verifyPassword } from "./password";
import { UserEntity } from "./user.entity";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

// Only load the image for the user's own profile and session responses.
function profileQuery(users: Repository<UserEntity>) {
  return users.createQueryBuilder("user")
    .addSelect("user.avatar")
    .leftJoinAndSelect("user.roles", "role");
}

function cleanAvatar(value: unknown): string {
  const prefix = "data:image/webp;base64,";
  if (typeof value === "string" && value.length <= 96000 && value.startsWith(prefix)) {
    const encoded = value.slice(prefix.length);
    const bytes = Buffer.from(encoded, "base64");
    if (
      bytes.length >= 30 && bytes.toString("base64") === encoded &&
      bytes.toString("latin1", 0, 4) === "RIFF" &&
      bytes.readUInt32LE(4) === bytes.length - 8 &&
      bytes.toString("latin1", 8, 12) === "WEBP" &&
      ["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("latin1", 12, 16))
    ) return value;
  }
  throw new BadRequestException("Ảnh đại diện không hợp lệ hoặc quá lớn.");
}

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
    return this.dataSource.transaction(async (manager) => {
      await this.otp.consumeRegistration(manager, email, input.otp, input.proof);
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
    const user = await profileQuery(this.users)
      .addSelect("user.passwordHash")
      .where("user.email = :email", { email })
      .getOne();
    if (
      !user ||
      !user.isActive ||
      !user.hasPassword ||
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

  // Đăng nhập/đăng ký bằng Google: xác minh ID token rồi tự tạo tài khoản CUSTOMER.
  async loginWithGoogle(input: GoogleLoginDto): Promise<AuthResult | { requiresOtp: true; email: string }> {
    const profile = await this.resolveGoogleProfile(input);
    if (input.otp === undefined && !await this.users.existsBy({ email: profile.email })) {
      await this.otp.send(profile.email, "GOOGLE", profile.subject);
      return { requiresOtp: true, email: profile.email };
    }
    // Verify outside the account transaction so rejected attempts remain counted.
    if (input.otp !== undefined)
      await this.otp.verify(profile.email, "GOOGLE", input.otp, profile.subject);
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      const existing = await profileQuery(users)
        .where("user.email = :email", { email: profile.email })
        .getOne();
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
      if (input.otp === undefined) throw new BadRequestException("Hãy xác thực lại email Google.");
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
        hasPassword: false,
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

  private readonly google = new OAuth2Client();

  private async resolveGoogleProfile(input: GoogleLoginDto) {
    const audience = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!audience) throw new PublicServiceUnavailableException("Chưa cấu hình đăng nhập Google.");
    if (typeof input?.idToken !== "string" || !input.idToken.trim())
      throw new BadRequestException("Thiếu Google ID Token.");
    const ticket = await this.google.verifyIdToken({ idToken: input.idToken, audience })
      .catch(() => { throw new UnauthorizedException("Không xác minh được Google ID Token."); });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email_verified || !payload.email)
      throw new UnauthorizedException("Tài khoản Google chưa xác minh email.");
    const email = normalizedEmail(payload.email);
    return { subject: payload.sub, email, displayName: cleanDisplayName(payload.name?.trim() || email.split("@")[0]) };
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
      const user = await profileQuery(manager.getRepository(UserEntity))
        .where("user.id = :id", { id: previous.userId })
        .getOne();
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
    currentPassword: string | undefined,
    newPassword: string,
    otp?: string,
  ): Promise<string> {
    validatePassword(newPassword);
    return this.dataSource.transaction(async (manager) => {
      const userRepo = manager.getRepository(UserEntity);
      const user = await userRepo
        .createQueryBuilder("user")
        .addSelect("user.passwordHash")
        .setLock("pessimistic_write")
        .where("user.id = :id", { id: auth.userId })
        .getOne();
      if (!user?.isActive) throw new UnauthorizedException();
      if (user.hasPassword && (typeof currentPassword !== "string" ||
          currentPassword.length > 128 || !(await verifyPassword(currentPassword, user.passwordHash))))
        throw new BadRequestException("Mật khẩu hiện tại không đúng.");
      if (typeof otp === "string" && otp.trim()) {
        await this.otp.verify(user.email, "CHANGE_PASSWORD", otp.trim());
      }
      user.passwordHash = await hashPassword(newPassword);
      user.hasPassword = true;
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
      return this.issueAccessToken(user, auth.sessionId);
    });
  }

  async updateProfile(
    auth: AuthContext,
    input: UpdateMeDto,
  ): Promise<Record<string, unknown>> {
    const changes: UpdateMeDto = {};
    if (input?.displayName !== undefined)
      changes.displayName = cleanDisplayName(input.displayName);
    if (input?.avatar !== undefined)
      changes.avatar = cleanAvatar(input.avatar);
    if (!Object.keys(changes).length)
      throw new BadRequestException("Thiếu thông tin cần cập nhật.");
    await this.users.update({ id: auth.userId, isActive: true }, changes);
    return this.getCurrentUser(auth);
  }

  async getCurrentUser(auth: AuthContext): Promise<Record<string, unknown>> {
    const user = await profileQuery(this.users)
      .where("user.id = :id", { id: auth.userId })
      .getOne();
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
    hasPassword: boolean;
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
      hasPassword: user.hasPassword,
      mustChangePassword: user.mustChangePassword,
    };
  }

  publicUser(user: UserEntity): Record<string, unknown> {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatar: user.avatar ?? null,
      isActive: user.isActive,
      hasPassword: user.hasPassword,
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
    return {
      accessToken: this.issueAccessToken(user, id),
      expiresIn: this.accessTtl,
      refreshExpiresIn: this.refreshTtl,
      refreshCookie,
      user: this.publicUser(user),
    };
  }

  private issueAccessToken(user: UserEntity, sid: string): string {
    const iat = Math.floor(Date.now() / 1000);
    const claims: AccessClaims = {
      sub: user.id, sid, ver: user.authVersion, hasPassword: user.hasPassword,
      iat, exp: iat + this.accessTtl,
    };
    return signAccessToken(claims);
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
