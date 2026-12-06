import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ErrorCodes, conflict, notFound } from '../../common/api-error';
import { listResponse, normalizePagination, type ListResponse } from '../../common/api-response';
import type { ActorContext } from '../../common/current-actor.decorator';
import { isDuplicateEntryError } from '../../common/duplicate-error';
import { AuditService } from '../../infrastructure/audit/audit.service';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service';
import {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  ReplaceSupplierProductsDto,
  UpdateSupplierDto,
  toSupplierDto,
  toSupplierProductDto,
  type SupplierDto,
  type SupplierProductDto,
} from './suppliers.dto';
import { SupplierEntity, SupplierProductEntity } from './suppliers.entity';

const ROUTE_CREATE = 'POST /api/v1/suppliers';

@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(SupplierEntity)
    private readonly suppliers: Repository<SupplierEntity>,
    @InjectRepository(SupplierProductEntity)
    private readonly supplierProducts: Repository<SupplierProductEntity>,
    private readonly dataSource: DataSource,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListSuppliersQueryDto): Promise<ListResponse<SupplierDto>> {
    const { page, pageSize, skip } = normalizePagination(query.page, query.pageSize);
    const builder = this.suppliers.createQueryBuilder('supplier');

    if (query.status) {
      builder.andWhere('supplier.status = :status', { status: query.status });
    }
    // Tìm kiếm từ khóa tự nhiên: khớp gần đúng mã hoặc tên nhà cung cấp.
    const term = query.q?.trim();
    if (term) {
      builder.andWhere('(supplier.name LIKE :term OR supplier.code LIKE :term)', {
        term: `%${term}%`,
      });
    }

    const [rows, total] = await builder
      .orderBy('supplier.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();

    return listResponse(rows.map(toSupplierDto), { page, pageSize, total });
  }

  /** Mảng phẳng cho admin-portal legacy GET /api/suppliers (qua Gateway). */
  async listAll(): Promise<SupplierDto[]> {
    const rows = await this.suppliers.find({ order: { createdAt: 'DESC' } });
    return rows.map(toSupplierDto);
  }

  async getById(id: string): Promise<SupplierDto> {
    const entity = await this.requireSupplier(id);
    return toSupplierDto(entity);
  }

  /** Danh mục sản phẩm cung ứng hiện tại của nhà cung cấp (để gán lại trong giao diện). */
  async listProducts(id: string): Promise<SupplierProductDto[]> {
    await this.requireSupplier(id);
    const rows = await this.supplierProducts.find({
      where: { supplierId: id },
      order: { productId: 'ASC' },
    });
    return rows.map(toSupplierProductDto);
  }

  async create(
    dto: CreateSupplierDto,
    actor: ActorContext,
    idempotencyKey?: string,
  ): Promise<SupplierDto> {
    return this.idempotency.execute(
      {
        actorId: actor.id ?? 'anonymous',
        route: ROUTE_CREATE,
        key: idempotencyKey,
        requestBody: dto,
      },
      async () => {
        const now = new Date();
        const entity = this.suppliers.create({
          id: randomUUID(),
          code: dto.code.trim(),
          name: dto.name.trim(),
          phone: this.normalizeOptional(dto.phone),
          email: this.normalizeOptional(dto.email),
          address: this.normalizeOptional(dto.address),
          contactName: this.normalizeOptional(dto.contactName),
          status: 'ACTIVE',
          version: 1,
          createdBy: actor.id,
          updatedBy: actor.id,
          createdAt: now,
          updatedAt: now,
        });

        try {
          await this.suppliers.insert(entity);
        } catch (error) {
          if (isDuplicateEntryError(error)) {
            throw conflict(
              ErrorCodes.SUPPLIER_CODE_CONFLICT,
              `Mã nhà cung cấp "${entity.code}" đã tồn tại.`,
            );
          }
          throw error;
        }

        await this.audit.record({
          actorId: actor.id,
          action: 'supplier.create',
          entityType: 'supplier',
          entityId: entity.id,
          result: 'SUCCESS',
          detail: { code: entity.code },
        });
        return toSupplierDto(entity);
      },
    );
  }

  async update(
    id: string,
    dto: UpdateSupplierDto,
    actor: ActorContext,
  ): Promise<SupplierDto> {
    const entity = await this.requireSupplier(id);

    if (dto.expectedVersion !== undefined && dto.expectedVersion !== entity.version) {
      throw conflict(
        ErrorCodes.VERSION_CONFLICT,
        'Nhà cung cấp đã được cập nhật bởi yêu cầu khác, vui lòng tải lại.',
      );
    }

    if (dto.name !== undefined) entity.name = dto.name.trim();
    if (dto.phone !== undefined) entity.phone = this.normalizeOptional(dto.phone);
    if (dto.email !== undefined) entity.email = this.normalizeOptional(dto.email);
    if (dto.address !== undefined) entity.address = this.normalizeOptional(dto.address);
    if (dto.contactName !== undefined) {
      entity.contactName = this.normalizeOptional(dto.contactName);
    }
    if (dto.status !== undefined) entity.status = dto.status;

    entity.version += 1;
    entity.updatedBy = actor.id;
    entity.updatedAt = new Date();

    await this.suppliers.save(entity);
    await this.audit.record({
      actorId: actor.id,
      action: 'supplier.update',
      entityType: 'supplier',
      entityId: entity.id,
      result: 'SUCCESS',
      detail: { status: entity.status, version: entity.version },
    });
    return toSupplierDto(entity);
  }

  /** Thay toàn bộ danh sách sản phẩm cung ứng của nhà cung cấp. */
  async replaceProducts(
    id: string,
    dto: ReplaceSupplierProductsDto,
    actor: ActorContext,
  ): Promise<SupplierProductDto[]> {
    await this.requireSupplier(id);

    const now = new Date();
    const unique = new Map<string, string | null>();
    for (const product of dto.products) {
      unique.set(product.productId, this.normalizeOptional(product.supplierSku));
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(SupplierProductEntity, { supplierId: id });
      if (unique.size === 0) {
        return;
      }
      const rows = [...unique.entries()].map(([productId, supplierSku]) =>
        manager.create(SupplierProductEntity, {
          supplierId: id,
          productId,
          supplierSku,
          createdAt: now,
        }),
      );
      await manager.insert(SupplierProductEntity, rows);
    });

    await this.audit.record({
      actorId: actor.id,
      action: 'supplier.replace_products',
      entityType: 'supplier',
      entityId: id,
      result: 'SUCCESS',
      detail: { productCount: unique.size },
    });

    const saved = await this.supplierProducts.find({
      where: { supplierId: id },
      order: { productId: 'ASC' },
    });
    return saved.map(toSupplierProductDto);
  }

  private async requireSupplier(id: string): Promise<SupplierEntity> {
    const entity = await this.suppliers.findOne({ where: { id } });
    if (!entity) {
      throw notFound('Không tìm thấy nhà cung cấp.');
    }
    return entity;
  }

  private normalizeOptional(value: string | undefined): string | null {
    if (value === undefined) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
}
