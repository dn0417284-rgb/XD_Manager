import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { DataSource, Repository } from "typeorm";
import { RoleEntity } from "../roles/role.entity";
import { SessionEntity } from "../sessions/session.entity";
import type { AuthContext } from "./auth.types";
import type { CreateManagedUserDto, UpdateManagedUserDto } from "./auth.dto";
import { AuthService } from "./auth.service";
import { hashPassword, validatePassword } from "./password";
import { UserEntity } from "./user.entity";

type ManagedRole = "OWNER" | "WAREHOUSE" | "CUSTOMER";

@Injectable()
export class AccountsService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly dataSource: DataSource,
    private readonly auth: AuthService,
  ) {}

  async list(
    role: ManagedRole,
    pageValue?: string,
    pageSizeValue?: string,
  ): Promise<{
    data: Record<string, unknown>[];
    meta: { page: number; pageSize: number; total: number };
  }> {
    const page = this.pageNumber(pageValue, 1, 1_000_000);
    const pageSize = this.pageNumber(pageSizeValue, 20, 100);
    const [users, total] = await this.users.findAndCount({
      where: { roles: { id: role } },
      relations: { roles: true },
      order: { createdAt: "DESC" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      data: users.map((user) => this.publicManagedUser(user)),
      meta: { page, pageSize, total },
    };
  }

  async create(
    actor: AuthContext,
    role: "OWNER" | "WAREHOUSE",
    input: CreateManagedUserDto,
  ): Promise<Record<string, unknown>> {
    const email = this.email(input?.email);
    const displayName = this.displayName(input?.displayName);
    try {
      validatePassword(input?.temporaryPassword);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "Mật khẩu tạm không hợp lệ.",
      );
    }
    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      if (await users.findOne({ where: { email } }))
        throw new ConflictException("Email này đã được sử dụng.");
      const roleEntity = await manager
        .getRepository(RoleEntity)
        .findOneBy({ id: role });
      if (!roleEntity)
        throw new Error(
          "Identity migrations must run before account creation.",
        );
      const user = users.create({
        id: randomUUID(),
        email,
        displayName,
        passwordHash: await hashPassword(input.temporaryPassword),
        isActive: true,
        authVersion: 1,
        mustChangePassword: true,
        roles: [roleEntity],
      });
      await users.save(user);
      await this.auth.audit(
        actor.userId,
        `IDENTITY_CREATE_${role}`,
        user.id,
        "SUCCESS",
        manager,
      );
      return this.publicManagedUser(user);
    });
  }

  async update(
    actor: AuthContext,
    role: ManagedRole,
    id: string,
    input: UpdateManagedUserDto,
  ): Promise<Record<string, unknown>> {
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new BadRequestException("Dữ liệu cập nhật không hợp lệ.");
    const allowed = new Set(["displayName", "isActive"]);
    if (Object.keys(input).some((key) => !allowed.has(key)))
      throw new BadRequestException(
        "Chỉ được cập nhật displayName hoặc isActive.",
      );
    const displayName =
      input.displayName === undefined
        ? undefined
        : this.displayName(input.displayName);
    if (input.isActive !== undefined && typeof input.isActive !== "boolean")
      throw new BadRequestException("isActive phải là boolean.");

    return this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({
        where: { id },
        relations: { roles: true },
        lock: { mode: "pessimistic_write" },
      });
      if (!user || !user.roles.some((item) => item.id === role))
        throw new NotFoundException("Không tìm thấy tài khoản.");
      if (displayName !== undefined) user.displayName = displayName;
      const changedStatus =
        input.isActive !== undefined && user.isActive !== input.isActive;
      if (input.isActive !== undefined) user.isActive = input.isActive;
      if (changedStatus) {
        user.authVersion += 1;
        await manager
          .getRepository(SessionEntity)
          .createQueryBuilder()
          .update()
          .set({ revokedAt: new Date() })
          .where("user_id = :id AND revoked_at IS NULL", { id })
          .execute();
      }
      await users.save(user);
      await this.auth.audit(
        actor.userId,
        `IDENTITY_UPDATE_${role}`,
        id,
        "SUCCESS",
        manager,
      );
      return this.publicManagedUser(user);
    });
  }

  async resetWarehousePassword(
    actor: AuthContext,
    id: string,
    temporaryPassword: string,
  ): Promise<void> {
    try {
      validatePassword(temporaryPassword);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : "Mật khẩu tạm không hợp lệ.",
      );
    }
    await this.dataSource.transaction(async (manager) => {
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({
        where: { id },
        relations: { roles: true },
        lock: { mode: "pessimistic_write" },
      });
      if (!user || !user.roles.some((item) => item.id === "WAREHOUSE"))
        throw new NotFoundException("Không tìm thấy tài khoản kho.");
      user.passwordHash = await hashPassword(temporaryPassword);
      user.hasPassword = true;
      user.mustChangePassword = true;
      user.authVersion += 1;
      await users.save(user);
      await manager
        .getRepository(SessionEntity)
        .createQueryBuilder()
        .update()
        .set({ revokedAt: new Date() })
        .where("user_id = :id AND revoked_at IS NULL", { id })
        .execute();
      await this.auth.audit(
        actor.userId,
        "IDENTITY_RESET_WAREHOUSE_PASSWORD",
        id,
        "SUCCESS",
        manager,
      );
    });
  }

  private publicManagedUser(user: UserEntity): Record<string, unknown> {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      roles: user.roles?.map((role) => role.id) ?? [],
      createdAt: user.createdAt,
    };
  }

  private email(value: unknown): string {
    if (typeof value !== "string")
      throw new BadRequestException("Email không hợp lệ.");
    const normalized = value.trim().toLowerCase();
    if (
      normalized.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    )
      throw new BadRequestException("Email không hợp lệ.");
    return normalized;
  }

  private displayName(value: unknown): string {
    if (typeof value !== "string" || !value.trim() || value.trim().length > 120)
      throw new BadRequestException("Tên hiển thị phải có từ 1 đến 120 ký tự.");
    return value.trim();
  }

  private pageNumber(
    value: string | undefined,
    fallback: number,
    max: number,
  ): number {
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(value))
      throw new BadRequestException("Tham số phân trang không hợp lệ.");
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max)
      throw new BadRequestException("Tham số phân trang ngoài giới hạn.");
    return parsed;
  }
}
