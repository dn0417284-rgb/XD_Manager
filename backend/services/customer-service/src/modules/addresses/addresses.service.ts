import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { DataSource, Repository } from "typeorm";
import type { CustomerAuthContext } from "../../auth/customer-auth.types";
import { CustomerEntity } from "../profiles/customer.entity";
import { ProfilesService } from "../profiles/profiles.service";
import type {
  CreateCustomerAddressDto,
  UpdateCustomerAddressDto,
} from "./addresses.dto";
import { CustomerAddressEntity } from "./customer-address.entity";

@Injectable()
export class AddressesService {
  constructor(
    @InjectRepository(CustomerAddressEntity)
    private readonly addresses: Repository<CustomerAddressEntity>,
    private readonly dataSource: DataSource,
    private readonly profiles: ProfilesService,
  ) {}

  async list(
    auth: CustomerAuthContext,
    pageValue?: string,
    pageSizeValue?: string,
  ) {
    const profile = await this.profiles.getOrCreate(auth);
    const page = this.page(pageValue, 1, 1_000_000);
    const pageSize = this.page(pageSizeValue, 20, 100);
    const [rows, total] = await this.addresses.findAndCount({
      where: { customerId: profile.id },
      order: { isDefault: "DESC", createdAt: "DESC" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      data: rows.map((row) => this.toDto(row)),
      meta: { page, pageSize, total },
    };
  }

  async assertOwnedByUser(userId: string, addressId: string): Promise<boolean> {
    const profile = await this.profiles.getByUserId(userId);
    if (!profile) return false;
    return !!(await this.addresses.findOne({
      where: { id: addressId, customerId: profile.id },
    }));
  }

  async getOwnedAddressByUser(userId: string, addressId: string) {
    const profile = await this.profiles.getByUserId(userId);
    if (!profile) return null;
    const address = await this.addresses.findOne({
      where: { id: addressId, customerId: profile.id },
    });
    if (!address) return null;
    return {
      recipient: address.recipient,
      phone: address.phone,
      addressText: address.addressText,
      providerAddressCodes: address.providerAddressCodes,
    };
  }

  async create(auth: CustomerAuthContext, input: CreateCustomerAddressDto) {
    this.validateInput(input, true);
    const profile = await this.profiles.getOrCreate(auth);
    return this.dataSource.transaction(async (manager) => {
      const customers = manager.getRepository(CustomerEntity);
      const lockedProfile = await customers.findOne({
        where: { id: profile.id, userId: auth.userId, status: "ACTIVE" },
        lock: { mode: "pessimistic_write" },
      });
      if (!lockedProfile)
        throw new NotFoundException("Không tìm thấy hồ sơ khách hàng.");
      const repo = manager.getRepository(CustomerAddressEntity);
      if (input.isDefault === true)
        await repo.update(
          { customerId: profile.id, isDefault: true },
          { isDefault: false },
        );
      const address = repo.create({
        id: randomUUID(),
        customerId: profile.id,
        recipient: input.recipient,
        phone: input.phone,
        addressText: input.addressText,
        providerAddressCodes: input.providerAddressCodes ?? null,
        isDefault: input.isDefault ?? false,
      });
      return { data: this.toDto(await repo.save(address)) };
    });
  }

  async update(
    auth: CustomerAuthContext,
    id: string,
    input: UpdateCustomerAddressDto,
  ) {
    this.validateInput(input, false);
    if (Object.keys(input).length === 0)
      throw new BadRequestException("Cần có ít nhất một trường để cập nhật.");
    const profile = await this.profiles.getOrCreate(auth);
    return this.dataSource.transaction(async (manager) => {
      const customers = manager.getRepository(CustomerEntity);
      const lockedProfile = await customers.findOne({
        where: { id: profile.id, userId: auth.userId, status: "ACTIVE" },
        lock: { mode: "pessimistic_write" },
      });
      if (!lockedProfile)
        throw new NotFoundException("Không tìm thấy hồ sơ khách hàng.");
      const repo = manager.getRepository(CustomerAddressEntity);
      const address = await repo.findOne({
        where: { id, customerId: profile.id },
      });
      if (!address) throw new NotFoundException("Không tìm thấy địa chỉ.");
      if (input.version !== undefined && input.version !== address.version)
        throw new ConflictException(
          "Địa chỉ đã được cập nhật; tải lại rồi thử lại.",
        );

      if (input.isDefault === true)
        await repo.update(
          { customerId: profile.id, isDefault: true },
          { isDefault: false },
        );
      if (input.recipient !== undefined) address.recipient = input.recipient;
      if (input.phone !== undefined) address.phone = input.phone;
      if (input.addressText !== undefined)
        address.addressText = input.addressText;
      if (input.providerAddressCodes !== undefined)
        address.providerAddressCodes = input.providerAddressCodes;
      if (input.isDefault !== undefined) address.isDefault = input.isDefault;
      return { data: this.toDto(await repo.save(address)) };
    });
  }

  async remove(
    auth: CustomerAuthContext,
    id: string,
  ): Promise<{ data: { success: true } }> {
    const profile = await this.profiles.getOrCreate(auth);
    await this.dataSource.transaction(async (manager) => {
      const customers = manager.getRepository(CustomerEntity);
      const lockedProfile = await customers.findOne({
        where: { id: profile.id, userId: auth.userId, status: "ACTIVE" },
        lock: { mode: "pessimistic_write" },
      });
      if (!lockedProfile)
        throw new NotFoundException("Không tìm thấy hồ sơ khách hàng.");
      const repo = manager.getRepository(CustomerAddressEntity);
      const address = await repo.findOne({
        where: { id, customerId: profile.id },
      });
      if (!address) throw new NotFoundException("Không tìm thấy địa chỉ.");
      await repo.softRemove(address);
    });
    return { data: { success: true } };
  }

  private toDto(address: CustomerAddressEntity): Record<string, unknown> {
    return {
      id: address.id,
      recipient: address.recipient,
      phone: address.phone,
      addressText: address.addressText,
      providerAddressCodes: address.providerAddressCodes,
      isDefault: address.isDefault,
      version: address.version,
      createdAt: address.createdAt,
      updatedAt: address.updatedAt,
    };
  }

  private validateInput(
    input: unknown,
    creating: boolean,
  ): asserts input is CreateCustomerAddressDto & UpdateCustomerAddressDto {
    if (!input || typeof input !== "object" || Array.isArray(input))
      throw new BadRequestException("Body phải là object JSON.");
    const value = input as Record<string, unknown>;
    const allowed = new Set([
      "recipient",
      "phone",
      "addressText",
      "providerAddressCodes",
      "isDefault",
      "version",
    ]);
    if (
      Object.keys(value).some((key) => !allowed.has(key)) ||
      (creating && value.version !== undefined)
    ) {
      throw new BadRequestException("Body chứa trường không được hỗ trợ.");
    }
    for (const key of ["recipient", "phone", "addressText"] as const) {
      const field = value[key];
      const required = creating || field !== undefined;
      if (!required) continue;
      const max = key === "recipient" ? 120 : key === "phone" ? 32 : 65535;
      const tooLong =
        typeof field === "string" &&
        (key === "addressText"
          ? Buffer.byteLength(field, "utf8") > max
          : field.length > max);
      if (typeof field !== "string" || !field.trim() || tooLong) {
        throw new BadRequestException(
          `${key} không hợp lệ (tối đa ${max} ký tự).`,
        );
      }
    }
    if (value.isDefault !== undefined && typeof value.isDefault !== "boolean")
      throw new BadRequestException("isDefault phải là boolean.");
    if (
      value.version !== undefined &&
      (!Number.isSafeInteger(value.version) || Number(value.version) < 1)
    ) {
      throw new BadRequestException("version không hợp lệ.");
    }
    if (
      value.providerAddressCodes !== undefined &&
      value.providerAddressCodes !== null
    ) {
      if (
        typeof value.providerAddressCodes !== "object" ||
        Array.isArray(value.providerAddressCodes)
      ) {
        throw new BadRequestException(
          "providerAddressCodes phải là object JSON hoặc null.",
        );
      }
    }
  }

  private page(
    value: string | undefined,
    fallback: number,
    max: number,
  ): number {
    if (value === undefined) return fallback;
    if (typeof value !== "string" || !/^\d+$/.test(value))
      throw new BadRequestException("Tham số phân trang không hợp lệ.");
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max)
      throw new BadRequestException("Tham số phân trang ngoài giới hạn.");
    return parsed;
  }
}
