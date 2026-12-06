import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, Repository } from 'typeorm';
import { BusinessException, ErrorCodes, conflict, notFound, unprocessable } from '../../common/api-error';
import { listResponse, normalizePagination, type ListResponse } from '../../common/api-response';
import type { ActorContext } from '../../common/current-actor.decorator';
import { isDuplicateEntryError } from '../../common/duplicate-error';
import { AuditService } from '../../infrastructure/audit/audit.service';
import { IdempotencyService } from '../../infrastructure/idempotency/idempotency.service';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { SupplierEntity } from '../suppliers/suppliers.entity';
import {
  toReceiptDto,
  type CancelReceiptDto,
  type ConfirmReceiptDto,
  type ConfirmReceiptItemDto,
  type ConfirmReceiptResultDto,
  type CreateReceiptDto,
  type ListReceiptsQueryDto,
  type ReceiptDto,
  type ReceiptItemInputDto,
  type UpdateReceiptDto,
} from './receipts.dto';
import { ReceiptEntity, ReceiptItemEntity } from './receipts.entity';

const ROUTE_CREATE = 'POST /api/v1/receipts';
const ROUTE_CONFIRM = 'POST /api/v1/receipts/:id/confirm';
const ROUTE_CANCEL = 'POST /api/v1/receipts/:id/cancel';

export const RECEIPT_CONFIRMED_EVENT = 'RECEIPT_CONFIRMED';
export const INVENTORY_APPLY_PATH = '/internal/v1/receipts/apply';

/** Phiếu nhập: DRAFT → CONFIRMING (outbox cộng kho) → CONFIRMED, hoặc DRAFT → CANCELLED. */
@Injectable()
export class ReceiptsService {
  constructor(
    @InjectRepository(ReceiptEntity)
    private readonly receipts: Repository<ReceiptEntity>,
    @InjectRepository(SupplierEntity)
    private readonly suppliers: Repository<SupplierEntity>,
    private readonly dataSource: DataSource,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListReceiptsQueryDto): Promise<ListResponse<ReceiptDto>> {
    const { page, pageSize, skip } = normalizePagination(query.page, query.pageSize);
    const builder = this.receipts.createQueryBuilder('receipt');

    if (query.status) {
      builder.andWhere('receipt.status = :status', { status: query.status });
    }
    if (query.supplierId) {
      builder.andWhere('receipt.supplierId = :supplierId', { supplierId: query.supplierId });
    }
    // Tìm kiếm từ khóa tự nhiên: khớp gần đúng mã phiếu hoặc tên/mã nhà cung cấp.
    const term = query.q?.trim();
    if (term) {
      builder.andWhere(
        '(receipt.code LIKE :term OR receipt.supplierName LIKE :term OR receipt.supplierCode LIKE :term)',
        { term: `%${term}%` },
      );
    }
    if (query.from) {
      builder.andWhere('receipt.createdAt >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      builder.andWhere('receipt.createdAt < :to', { to: new Date(query.to) });
    }

    const [rows, total] = await builder
      .orderBy('receipt.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();

    return listResponse(rows.map((row) => toReceiptDto(row)), { page, pageSize, total });
  }

  async getById(id: string): Promise<ReceiptDto> {
    const receipt = await this.loadReceipt(id);
    return toReceiptDto(receipt, this.sortItems(receipt.items));
  }

  async create(
    dto: CreateReceiptDto,
    actor: ActorContext,
    idempotencyKey?: string,
  ): Promise<ReceiptDto> {
    return this.idempotency.execute(
      {
        actorId: actor.id ?? 'anonymous',
        route: ROUTE_CREATE,
        key: idempotencyKey,
        requestBody: dto,
      },
      async () => {
        const supplier = await this.requireActiveSupplier(dto.supplierId);
        const now = new Date();
        const code = dto.code?.trim() || this.generateCode();
        const receiptId = randomUUID();

        await this.dataSource.transaction(async (manager) => {
          try {
            await manager.insert(ReceiptEntity, {
              id: receiptId,
              code,
              supplierId: supplier.id,
              supplierCode: supplier.code,
              supplierName: supplier.name,
              status: 'DRAFT',
              note: this.normalizeOptional(dto.note),
              confirmedAt: null,
              inventoryOperationId: null,
              version: 1,
              createdBy: actor.id,
              confirmedBy: null,
              createdAt: now,
              updatedAt: now,
            });
          } catch (error) {
            if (isDuplicateEntryError(error)) {
              throw conflict(
                ErrorCodes.RECEIPT_CODE_CONFLICT,
                `Mã phiếu nhập "${code}" đã tồn tại.`,
              );
            }
            throw error;
          }
          await manager.insert(
            ReceiptItemEntity,
            dto.items.map((item) => this.buildItem(receiptId, item, now)),
          );
        });

        await this.audit.record({
          actorId: actor.id,
          action: 'receipt.create',
          entityType: 'receipt',
          entityId: receiptId,
          result: 'SUCCESS',
          detail: { code, supplierId: supplier.id, lineCount: dto.items.length },
        });

        const saved = await this.loadReceipt(receiptId);
        return toReceiptDto(saved, this.sortItems(saved.items));
      },
    );
  }

  async update(id: string, dto: UpdateReceiptDto, actor: ActorContext): Promise<ReceiptDto> {
    const receipt = await this.loadReceipt(id);
    this.assertDraft(receipt);
    this.assertVersion(receipt, dto.expectedVersion);

    const now = new Date();
    await this.dataSource.transaction(async (manager) => {
      const patch: Partial<ReceiptEntity> = { version: receipt.version + 1, updatedAt: now };
      if (dto.note !== undefined) {
        patch.note = this.normalizeOptional(dto.note);
      }
      await manager.update(ReceiptEntity, { id }, patch);

      if (dto.items) {
        await manager.delete(ReceiptItemEntity, { receiptId: id });
        await manager.insert(
          ReceiptItemEntity,
          dto.items.map((item) => this.buildItem(id, item, now)),
        );
      }
    });

    await this.audit.record({
      actorId: actor.id,
      action: 'receipt.update',
      entityType: 'receipt',
      entityId: id,
      result: 'SUCCESS',
      detail: { replaceItems: dto.items !== undefined },
    });

    const saved = await this.loadReceipt(id);
    return toReceiptDto(saved, this.sortItems(saved.items));
  }

  /**
   * Chốt snapshot thực nhận và ghi outbox cộng kho.
   * operationId = receipt.id để inventory cộng kho đúng một lần (idempotent).
   */
  async confirm(
    id: string,
    dto: ConfirmReceiptDto,
    actor: ActorContext,
    idempotencyKey?: string,
  ): Promise<ConfirmReceiptResultDto> {
    return this.idempotency.execute(
      {
        actorId: actor.id ?? 'anonymous',
        route: `${ROUTE_CONFIRM}#${id}`,
        key: idempotencyKey,
        requestBody: dto,
      },
      async () => {
        const receipt = await this.loadReceipt(id);

        if (receipt.status === 'CONFIRMED') {
          return this.confirmResult(receipt);
        }
        if (receipt.status === 'CANCELLED') {
          throw conflict(
            ErrorCodes.RECEIPT_STATE_CONFLICT,
            'Phiếu nhập đã bị hủy, không thể xác nhận.',
          );
        }
        if (receipt.status === 'CONFIRMING') {
          throw conflict(
            ErrorCodes.OPERATION_PENDING,
            'Phiếu nhập đang được xử lý cộng kho, vui lòng thử lại sau.',
            true,
          );
        }

        this.assertVersion(receipt, dto.expectedVersion);

        const items = this.sortItems(receipt.items);
        if (items.length === 0) {
          throw unprocessable(
            ErrorCodes.RECEIPT_EMPTY,
            'Phiếu nhập phải có ít nhất một dòng hàng để xác nhận.',
          );
        }
        this.applyAcceptedQty(items, dto.items);

        const totalAccepted = items.reduce(
          (sum, item) => sum.plus(new Decimal(item.acceptedQty)),
          new Decimal(0),
        );
        if (totalAccepted.lte(0)) {
          throw unprocessable(
            ErrorCodes.RECEIPT_EMPTY,
            'Không thể xác nhận phiếu nhập rỗng: phải có ít nhất một dòng thực nhận lớn hơn 0.',
          );
        }

        const now = new Date();
        const operationId = receipt.id;

        await this.dataSource.transaction(async (manager) => {
          for (const item of items) {
            await manager.update(
              ReceiptItemEntity,
              { id: item.id },
              {
                acceptedQty: item.acceptedQty,
                lineTotal: this.computeLineTotal(item.acceptedQty, item.unitCost),
                note: item.note,
                updatedAt: now,
              },
            );
          }

          await manager.update(
            ReceiptEntity,
            { id },
            {
              status: 'CONFIRMING',
              inventoryOperationId: operationId,
              confirmedBy: actor.id,
              version: receipt.version + 1,
              updatedAt: now,
            },
          );

          await this.outbox.enqueue(manager, {
            aggregateType: 'receipt',
            aggregateId: receipt.id,
            eventType: RECEIPT_CONFIRMED_EVENT,
            targetService: 'inventory',
            targetPath: INVENTORY_APPLY_PATH,
            now,
            payload: this.buildInventoryPayload(receipt, items, now),
          });
        });

        await this.audit.record({
          actorId: actor.id,
          action: 'receipt.confirm',
          entityType: 'receipt',
          entityId: id,
          result: 'SUCCESS',
          detail: { operationId },
        });

        return {
          id,
          operationId,
          status: 'CONFIRMING',
          statusUrl: `/api/v1/receipts/${id}`,
        };
      },
    );
  }

  async cancel(
    id: string,
    dto: CancelReceiptDto,
    actor: ActorContext,
    idempotencyKey?: string,
  ): Promise<ReceiptDto> {
    return this.idempotency.execute(
      {
        actorId: actor.id ?? 'anonymous',
        route: `${ROUTE_CANCEL}#${id}`,
        key: idempotencyKey,
        requestBody: dto,
      },
      async () => {
        const receipt = await this.loadReceipt(id);

        if (receipt.status === 'CANCELLED') {
          return toReceiptDto(receipt, this.sortItems(receipt.items));
        }
        if (receipt.status !== 'DRAFT') {
          throw conflict(
            ErrorCodes.RECEIPT_STATE_CONFLICT,
            'Chỉ hủy được phiếu nhập ở trạng thái DRAFT.',
          );
        }
        this.assertVersion(receipt, dto.expectedVersion);

        const now = new Date();
        await this.receipts.update(
          { id },
          { status: 'CANCELLED', version: receipt.version + 1, updatedAt: now },
        );

        await this.audit.record({
          actorId: actor.id,
          action: 'receipt.cancel',
          entityType: 'receipt',
          entityId: id,
          result: 'SUCCESS',
          detail: { reason: dto.reason ?? null },
        });

        receipt.status = 'CANCELLED';
        receipt.version += 1;
        receipt.updatedAt = now;
        return toReceiptDto(receipt, this.sortItems(receipt.items));
      },
    );
  }

  // --- helpers -------------------------------------------------------------

  private confirmResult(receipt: ReceiptEntity): ConfirmReceiptResultDto {
    return {
      id: receipt.id,
      operationId: receipt.inventoryOperationId ?? receipt.id,
      status: receipt.status,
      statusUrl: `/api/v1/receipts/${receipt.id}`,
    };
  }

  private async loadReceipt(id: string): Promise<ReceiptEntity> {
    const entity = await this.receipts.findOne({ where: { id }, relations: { items: true } });
    if (!entity) {
      throw notFound('Không tìm thấy phiếu nhập.');
    }
    return entity;
  }

  private async requireActiveSupplier(id: string): Promise<SupplierEntity> {
    const supplier = await this.suppliers.findOne({ where: { id } });
    if (!supplier) {
      throw notFound('Không tìm thấy nhà cung cấp.');
    }
    if (supplier.status !== 'ACTIVE') {
      throw unprocessable(
        ErrorCodes.VALIDATION_ERROR,
        'Nhà cung cấp đã ngừng hợp tác, không thể lập phiếu nhập.',
      );
    }
    return supplier;
  }

  private buildItem(
    receiptId: string,
    input: ReceiptItemInputDto,
    now: Date,
  ): ReceiptItemEntity {
    const plannedQty = input.plannedQty.trim();
    const acceptedQty =
      input.acceptedQty !== undefined ? input.acceptedQty.trim() : plannedQty;
    return {
      id: randomUUID(),
      receiptId,
      productId: input.productId,
      productName: input.productName.trim(),
      unitName: input.unitName.trim(),
      plannedQty,
      acceptedQty,
      unitCost: input.unitCost,
      lineTotal: this.computeLineTotal(acceptedQty, input.unitCost),
      note: this.normalizeOptional(input.note),
      createdAt: now,
      updatedAt: now,
    } as ReceiptItemEntity;
  }

  private applyAcceptedQty(
    items: ReceiptItemEntity[],
    overrides?: ConfirmReceiptItemDto[],
  ): void {
    if (!overrides || overrides.length === 0) {
      return;
    }
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const override of overrides) {
      const target = byId.get(override.itemId);
      if (!target) {
        throw new BusinessException(
          ErrorCodes.RECEIPT_ITEM_NOT_FOUND,
          'Dòng phiếu nhập không thuộc phiếu này.',
          HttpStatus.NOT_FOUND,
        );
      }
      target.acceptedQty = override.acceptedQty.trim();
      if (override.note !== undefined) {
        target.note = this.normalizeOptional(override.note);
      }
    }
  }

  private buildInventoryPayload(
    receipt: ReceiptEntity,
    items: ReceiptItemEntity[],
    now: Date,
  ): Record<string, unknown> {
    return {
      operationId: receipt.id,
      receiptId: receipt.id,
      receiptCode: receipt.code,
      supplierId: receipt.supplierId,
      supplierCode: receipt.supplierCode,
      supplierName: receipt.supplierName,
      confirmedAt: now.toISOString(),
      lines: items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        unitName: item.unitName,
        quantity: item.acceptedQty,
        unitCost: item.unitCost,
      })),
    };
  }

  /** line_total = accepted_qty × unit_cost, ROUND_HALF_UP về đồng (VND). */
  private computeLineTotal(acceptedQty: string, unitCost: string): string {
    return new Decimal(acceptedQty)
      .times(new Decimal(unitCost))
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toFixed(0);
  }

  private sortItems(items: ReceiptItemEntity[]): ReceiptItemEntity[] {
    return [...items].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
    );
  }

  private assertDraft(receipt: ReceiptEntity): void {
    if (receipt.status !== 'DRAFT') {
      throw conflict(
        ErrorCodes.RECEIPT_STATE_CONFLICT,
        'Chỉ được sửa phiếu nhập ở trạng thái DRAFT.',
      );
    }
  }

  private assertVersion(receipt: ReceiptEntity, expectedVersion?: number): void {
    if (expectedVersion !== undefined && expectedVersion !== receipt.version) {
      throw conflict(
        ErrorCodes.VERSION_CONFLICT,
        'Phiếu nhập đã được cập nhật bởi yêu cầu khác, vui lòng tải lại.',
      );
    }
  }

  private normalizeOptional(value: string | undefined): string | null {
    if (value === undefined) {
      return null;
    }
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }

  private generateCode(): string {
    const now = new Date();
    const stamp = [
      now.getUTCFullYear(),
      String(now.getUTCMonth() + 1).padStart(2, '0'),
      String(now.getUTCDate()).padStart(2, '0'),
      String(now.getUTCHours()).padStart(2, '0'),
      String(now.getUTCMinutes()).padStart(2, '0'),
      String(now.getUTCSeconds()).padStart(2, '0'),
    ].join('');
    return `PN-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
  }
}
