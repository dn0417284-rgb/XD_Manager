import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { QueryFailedError, Repository } from 'typeorm';
import type { CustomerAuthContext } from '../../auth/customer-auth.types';
import type { UpdateCustomerProfileDto } from './profile.dto';
import { CustomerEntity } from './customer.entity';

function duplicateKey(error: unknown): boolean {
  return error instanceof QueryFailedError &&
    typeof error.driverError === 'object' && error.driverError !== null &&
    'code' in error.driverError && error.driverError.code === 'ER_DUP_ENTRY';
}

@Injectable()
export class ProfilesService {
  constructor(@InjectRepository(CustomerEntity) private readonly customers: Repository<CustomerEntity>) {}

  async getOrCreate(auth: CustomerAuthContext): Promise<CustomerEntity> {
    const existing = await this.customers.findOne({ where: { userId: auth.userId, status: 'ACTIVE' } });
    if (existing) return existing;
    const profile = this.customers.create({
      id: randomUUID(), userId: auth.userId, name: auth.displayName, phone: null, status: 'ACTIVE',
    });
    try {
      return await this.customers.save(profile);
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      const raced = await this.customers.findOne({ where: { userId: auth.userId, status: 'ACTIVE' } });
      if (!raced) throw error;
      return raced;
    }
  }

  async listAdminSummaries(): Promise<Array<{ userId: string; phone: string | null }>> {
    const rows = await this.customers.find({ select: { userId: true, phone: true } });
    return rows.map(({ userId, phone }) => ({ userId, phone }));
  }

  getByUserId(userId: string) {
    return this.customers.findOne({ where: { userId, status: 'ACTIVE' } });
  }

  async update(auth: CustomerAuthContext, input: UpdateCustomerProfileDto): Promise<Record<string, unknown>> {
    this.assertObject(input);
    const allowed = new Set(['name', 'phone']);
    if (Object.keys(input).length === 0 || Object.keys(input).some((key) => !allowed.has(key))) {
      throw new BadRequestException('Chỉ được cập nhật name hoặc phone.');
    }
    const profile = await this.getOrCreate(auth);
    if (input.name !== undefined) {
      if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 120) {
        throw new BadRequestException('name phải có từ 1 đến 120 ký tự.');
      }
      profile.name = input.name.trim();
    }
    if (input.phone !== undefined) {
      if (input.phone !== null && (typeof input.phone !== 'string' || input.phone.length > 32)) {
        throw new BadRequestException('phone phải là chuỗi tối đa 32 ký tự hoặc null.');
      }
      profile.phone = input.phone;
    }
    return this.toDto(await this.customers.save(profile));
  }

  toDto(profile: CustomerEntity): Record<string, unknown> {
    return {
      id: profile.id,
      name: profile.name,
      phone: profile.phone,
      status: profile.status,
      version: profile.version,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }

  private assertObject(value: unknown): asserts value is UpdateCustomerProfileDto {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Body phải là object JSON.');
  }
}
