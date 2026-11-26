import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ErrorCodes, conflict, notFound, unprocessable } from '../../common/api-error';
import { listResponse, normalizePagination, type ListResponse } from '../../common/api-response';
import type { ActorContext } from '../../common/current-actor.decorator';
import { isDuplicateEntryError } from '../../common/duplicate-error';
import { AuditService } from '../../infrastructure/audit/audit.service';
import { StockOperationEntity } from '../stock/stock.entity';
import { StockService } from '../stock/stock.service';
import {
  toCountDto,
  type ApplyCountResultDto,
  type CountActionDto,
  type CountLineInputDto,
  type CountDto,
  type CreateCountDto,
  type ListCountsQueryDto,
  type UpdateCountDto,
} from './counts.dto';
import {
  InventoryLockEntity,
  StockAdjustmentEntity,
  StockCountEntity,
  StockCountItemEntity,
} from './counts.entity';

/** Thời hạn khóa mềm kiểm kê; gia hạn mỗi lần cập nhật/gửi duyệt. */
const LOCK_LEASE_MS = 24 * 60 * 60 * 1000;

/**
 * Quy trình kiểm kê: DRAFT → COUNTED (submit) → APPROVED (OWNER duyệt) → APPLIED (tạo operation).
 * Trong lúc kiểm kê, sản phẩm bị khóa mềm (inventory_locks) để chặn giữ/nhập/xuất.
 */
@Injectable()
export class CountsService {
  constructor(
    @InjectRepository(StockCountEntity)
    private readonly counts: Repository<StockCountEntity>,
    @InjectRepository(StockCountItemEntity)
    private readonly items: Repository<StockCountItemEntity>,
    @InjectRepository(InventoryLockEntity)
    private readonly locks: Repository<InventoryLockEntity>,
    private readonly dataSource: DataSource,
    private readonly stock: StockService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListCountsQueryDto): Promise<ListResponse<CountDto>> {
    const { page, pageSize, skip } = normalizePagination(query.page, query.pageSize);
    const builder = this.counts.createQueryBuilder('count');
    if (query.status) {
      builder.andWhere('count.status = :status', { status: query.status });
    }
    // Tìm kiếm từ khóa tự nhiên: khớp gần đúng mã phiếu, mã định danh hoặc ghi chú.
    const term = query.q?.trim();
    if (term) {
      builder.andWhere('(count.code LIKE :term OR count.id LIKE :term OR count.note LIKE :term)', {
        term: `%${term}%`,
      });
    }
    const [rows, total] = await builder
      .orderBy('count.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();
    const data = await Promise.all(rows.map((row) => this.buildDto(this.dataSource.manager, row)));
    return listResponse(data, { page, pageSize, total });
  }

  async getById(id: string): Promise<CountDto> {
    const count = await this.loadCount(id);
    return this.buildDto(this.dataSource.manager, count);
  }

  /** Mở phiếu kiểm kê DRAFT; snapshot system_qty và khóa mềm các sản phẩm. */
  async create(dto: CreateCountDto, actor: ActorContext): Promise<CountDto> {
    const lines = this.normalizeLines(dto.lines);
    const code = dto.code?.trim() || this.generateCode();
    const countId = randomUUID();
    const now = new Date();

    return this.dataSource.transaction(async (manager) => {
      const balances = await this.stock.lockBalances(
        manager,
        lines.map((line) => line.productId),
      );
      await this.stock.assertNoInventoryLock(
        manager,
        lines.map((line) => line.productId),
        now,
      );

      try {
        await manager.insert(StockCountEntity, {
          id: countId,
          code,
          status: 'DRAFT',
          note: dto.note?.trim() || null,
          countedAt: null,
          approvedBy: null,
          approvedAt: null,
          appliedAt: null,
          operationId: null,
          version: 1,
          createdBy: actor.id,
          createdAt: now,
          updatedAt: now,
        });
      } catch (error) {
        if (isDuplicateEntryError(error)) {
          throw conflict('COUNT_CODE_CONFLICT', `Mã phiếu kiểm kê "${code}" đã tồn tại.`);
        }
        throw error;
      }

      const itemRows = lines.map((line) => {
        const balance = balances.get(line.productId);
        return {
          countId,
          productId: line.productId,
          systemQty: balance ? new Decimal(balance.onHand).toFixed(3) : '0.000',
          countedQty: line.countedQty ? new Decimal(line.countedQty).toFixed(3) : null,
          reason: line.reason ?? null,
          createdAt: now,
          updatedAt: now,
        };
      });
      await manager.insert(StockCountItemEntity, itemRows);

      await this.acquireLocks(
        manager,
        countId,
        lines.map((line) => line.productId),
        now,
      );

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'count.create',
          entityType: 'stock_count',
          entityId: countId,
          result: 'SUCCESS',
          detail: { code, lineCount: itemRows.length },
        },
        manager,
      );

      const saved = await manager
        .getRepository(StockCountEntity)
        .findOneOrFail({ where: { id: countId } });
      return toCountDto(saved, itemRows as StockCountItemEntity[]);
    });
  }

  /** Cập nhật số đếm ở DRAFT; gia hạn khóa mềm. */
  async update(id: string, dto: UpdateCountDto, actor: ActorContext): Promise<CountDto> {
    const lines = this.normalizeLines(dto.lines);
    const now = new Date();

    return this.dataSource.transaction(async (manager) => {
      const count = await this.lockCount(manager, id);
      if (count.status !== 'DRAFT') {
        throw conflict(
          ErrorCodes.COUNT_STATE_CONFLICT,
          'Chỉ được sửa phiếu kiểm kê ở trạng thái DRAFT.',
        );
      }
      this.assertVersion(count, dto.expectedVersion);

      const existing = await manager
        .getRepository(StockCountItemEntity)
        .find({ where: { countId: id } });
      const byProduct = new Map(existing.map((item) => [item.productId, item]));

      for (const line of lines) {
        if (!byProduct.has(line.productId)) {
          throw unprocessable(
            ErrorCodes.VALIDATION_ERROR,
            `Sản phẩm ${line.productId} không thuộc phiếu kiểm kê này.`,
          );
        }
        await manager.update(
          StockCountItemEntity,
          { countId: id, productId: line.productId },
          {
            countedQty: line.countedQty ? new Decimal(line.countedQty).toFixed(3) : null,
            reason: line.reason ?? null,
            updatedAt: now,
          },
        );
      }

      await manager.update(
        StockCountEntity,
        { id },
        {
          note: dto.note !== undefined ? dto.note.trim() || null : count.note,
          version: count.version + 1,
          updatedAt: now,
        },
      );
      await this.acquireLocks(
        manager,
        id,
        existing.map((item) => item.productId),
        now,
      );

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'count.update',
          entityType: 'stock_count',
          entityId: id,
          result: 'SUCCESS',
        },
        manager,
      );

      const saved = await manager
        .getRepository(StockCountEntity)
        .findOneOrFail({ where: { id } });
      const items = await manager
        .getRepository(StockCountItemEntity)
        .find({ where: { countId: id } });
      return toCountDto(saved, items);
    });
  }

  /** Gửi duyệt: DRAFT → COUNTED; yêu cầu mọi dòng đã có số đếm. */
  async submit(id: string, dto: CountActionDto, actor: ActorContext): Promise<CountDto> {
    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      const count = await this.lockCount(manager, id);
      if (count.status !== 'DRAFT') {
        throw conflict(
          ErrorCodes.COUNT_STATE_CONFLICT,
          'Chỉ gửi duyệt được phiếu kiểm kê ở trạng thái DRAFT.',
        );
      }
      this.assertVersion(count, dto.expectedVersion);

      const items = await manager
        .getRepository(StockCountItemEntity)
        .find({ where: { countId: id } });
      const missing = items.filter((item) => item.countedQty === null);
      if (missing.length > 0) {
        throw unprocessable(
          ErrorCodes.VALIDATION_ERROR,
          `Còn ${missing.length} dòng chưa nhập số đếm thực tế.`,
        );
      }

      await manager.update(
        StockCountEntity,
        { id },
        { status: 'COUNTED', countedAt: now, version: count.version + 1, updatedAt: now },
      );
      await this.acquireLocks(
        manager,
        id,
        items.map((item) => item.productId),
        now,
      );

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'count.submit',
          entityType: 'stock_count',
          entityId: id,
          result: 'SUCCESS',
        },
        manager,
      );

      count.status = 'COUNTED';
      count.countedAt = now;
      count.version += 1;
      count.updatedAt = now;
      return toCountDto(count, items);
    });
  }

  /** Duyệt kiểm kê: COUNTED → APPROVED. Chỉ OWNER (kiểm tra ở controller). */
  async approve(id: string, dto: CountActionDto, actor: ActorContext): Promise<CountDto> {
    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      const count = await this.lockCount(manager, id);
      if (count.status !== 'COUNTED') {
        throw conflict(
          ErrorCodes.COUNT_STATE_CONFLICT,
          'Chỉ duyệt được phiếu kiểm kê ở trạng thái COUNTED.',
        );
      }
      this.assertVersion(count, dto.expectedVersion);

      await manager.update(
        StockCountEntity,
        { id },
        {
          status: 'APPROVED',
          approvedBy: actor.id,
          approvedAt: now,
          version: count.version + 1,
          updatedAt: now,
        },
      );

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'count.approve',
          entityType: 'stock_count',
          entityId: id,
          result: 'SUCCESS',
        },
        manager,
      );

      count.status = 'APPROVED';
      count.approvedBy = actor.id;
      count.approvedAt = now;
      count.version += 1;
      count.updatedAt = now;
      const items = await manager
        .getRepository(StockCountItemEntity)
        .find({ where: { countId: id } });
      return toCountDto(count, items);
    });
  }

  /**
   * Áp dụng kiểm kê: APPROVED → APPLIED, ghi operation ADJUSTMENT + stock_movements,
   * điều chỉnh on_hand về số đếm. Idempotent: lặp lại không điều chỉnh kép.
   */
  async apply(id: string, dto: CountActionDto, actor: ActorContext): Promise<ApplyCountResultDto> {
    const current = await this.loadCount(id);
    if (current.status === 'APPLIED' && current.operationId) {
      return this.replayResult(current);
    }
    if (current.status !== 'APPROVED') {
      throw conflict(
        ErrorCodes.COUNT_STATE_CONFLICT,
        'Chỉ áp dụng được phiếu kiểm kê đã được duyệt (APPROVED).',
      );
    }

    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      const count = await this.lockCount(manager, id);
      if (count.status === 'APPLIED' && count.operationId) {
        return this.replayResult(count);
      }
      if (count.status !== 'APPROVED') {
        throw conflict(
          ErrorCodes.COUNT_STATE_CONFLICT,
          'Chỉ áp dụng được phiếu kiểm kê đã được duyệt (APPROVED).',
        );
      }
      this.assertVersion(count, dto.expectedVersion);

      const items = await manager
        .getRepository(StockCountItemEntity)
        .find({ where: { countId: id } });
      const uncounted = items.filter((item) => item.countedQty === null);
      if (uncounted.length > 0) {
        throw unprocessable(
          ErrorCodes.VALIDATION_ERROR,
          `Còn ${uncounted.length} dòng chưa có số đếm, không thể áp dụng.`,
        );
      }

      const balances = await this.stock.lockBalances(
        manager,
        items.map((item) => item.productId),
      );

      const deltas: { productId: string; delta: string }[] = [];
      for (const item of items) {
        const counted = new Decimal(item.countedQty as string);
        const balance = balances.get(item.productId);
        const onHand = balance ? new Decimal(balance.onHand) : new Decimal(0);
        const reserved = balance ? new Decimal(balance.reserved) : new Decimal(0);
        if (counted.lt(reserved)) {
          throw unprocessable(
            ErrorCodes.BELOW_RESERVED,
            `Số đếm (${counted.toFixed(3)}) nhỏ hơn lượng đang giữ (${reserved.toFixed(
              3,
            )}) của sản phẩm ${item.productId}.`,
          );
        }
        deltas.push({
          productId: item.productId,
          delta: counted.minus(onHand).toFixed(3),
        });
      }

      await this.stock.applyDeltas(
        manager,
        deltas.map((line) => ({
          productId: line.productId,
          onHandDelta: line.delta,
          reservedDelta: '0',
        })),
        now,
      );

      const write = await this.stock.writeOperation(manager, {
        sourceService: 'inventory',
        sourceId: count.id,
        operationType: 'ADJUSTMENT',
        result: { countId: count.id, code: count.code, lines: deltas },
      });

      await this.stock.writeMovements(
        manager,
        write.operationId,
        deltas.map((line) => ({
          productId: line.productId,
          movementType: 'ADJUSTMENT' as const,
          onHandDelta: line.delta,
          reservedDelta: '0',
          note: `Điều chỉnh theo kiểm kê ${count.code}`,
        })),
        now,
      );

      await manager.insert(StockAdjustmentEntity, {
        countId: count.id,
        operationId: write.operationId,
        reason: dto.reason?.trim() || count.note,
        approvedBy: count.approvedBy,
        createdAt: now,
      });

      await manager.update(
        StockCountEntity,
        { id },
        {
          status: 'APPLIED',
          appliedAt: now,
          operationId: write.operationId,
          version: count.version + 1,
          updatedAt: now,
        },
      );

      await this.releaseLocks(manager, id);

      await this.stock.emitStockUpdated(manager, {
        operationId: write.operationId,
        sourceService: 'inventory',
        occurredAt: now,
        changes: deltas.map((line) => ({
          productId: line.productId,
          movementType: 'ADJUSTMENT' as const,
          onHandDelta: line.delta,
          reservedDelta: '0',
        })),
      });

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'count.apply',
          entityType: 'stock_count',
          entityId: id,
          result: 'SUCCESS',
          detail: { operationId: write.operationId, lineCount: deltas.length },
        },
        manager,
      );

      return {
        id,
        status: 'APPLIED',
        operationId: write.operationId,
        applied: true,
        duplicate: false,
        lines: deltas,
      };
    });
  }

  /** Hủy phiếu kiểm kê chưa áp dụng; giải phóng khóa mềm. */
  async cancel(id: string, dto: CountActionDto, actor: ActorContext): Promise<CountDto> {
    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      const count = await this.lockCount(manager, id);
      if (count.status === 'APPLIED' || count.status === 'CANCELLED') {
        throw conflict(
          ErrorCodes.COUNT_STATE_CONFLICT,
          'Không thể hủy phiếu kiểm kê đã áp dụng hoặc đã hủy.',
        );
      }
      this.assertVersion(count, dto.expectedVersion);

      await manager.update(
        StockCountEntity,
        { id },
        {
          status: 'CANCELLED',
          version: count.version + 1,
          updatedAt: now,
        },
      );
      await this.releaseLocks(manager, id);

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'count.cancel',
          entityType: 'stock_count',
          entityId: id,
          result: 'SUCCESS',
        },
        manager,
      );

      count.status = 'CANCELLED';
      count.version += 1;
      count.updatedAt = now;
      const items = await manager
        .getRepository(StockCountItemEntity)
        .find({ where: { countId: id } });
      return toCountDto(count, items);
    });
  }

  // --- helpers -------------------------------------------------------------

  private async loadCount(id: string): Promise<StockCountEntity> {
    const entity = await this.counts.findOne({ where: { id } });
    if (!entity) {
      throw notFound('Không tìm thấy phiếu kiểm kê.');
    }
    return entity;
  }

  private async lockCount(manager: EntityManager, id: string): Promise<StockCountEntity> {
    const entity = await manager
      .getRepository(StockCountEntity)
      .createQueryBuilder('count')
      .setLock('pessimistic_write')
      .where('count.id = :id', { id })
      .getOne();
    if (!entity) {
      throw notFound('Không tìm thấy phiếu kiểm kê.');
    }
    return entity;
  }

  private async buildDto(manager: EntityManager, count: StockCountEntity): Promise<CountDto> {
    const items = await manager
      .getRepository(StockCountItemEntity)
      .find({ where: { countId: count.id } });
    return toCountDto(count, items);
  }

  private async replayResult(count: StockCountEntity): Promise<ApplyCountResultDto> {
    const operation = count.operationId
      ? await this.dataSource.manager
          .getRepository(StockOperationEntity)
          .findOne({ where: { id: count.operationId } })
      : null;
    const stored = (operation?.result as { lines?: ApplyCountResultDto['lines'] } | undefined)
      ?.lines;
    return {
      id: count.id,
      status: 'APPLIED',
      operationId: count.operationId ?? '',
      applied: false,
      duplicate: true,
      lines: Array.isArray(stored) ? stored : [],
    };
  }

  /** Khóa mềm sản phẩm kiểm kê; chặn nếu phiếu khác đang giữ khóa còn hiệu lực. */
  private async acquireLocks(
    manager: EntityManager,
    countId: string,
    productIds: readonly string[],
    now: Date,
  ): Promise<void> {
    const ids = [...new Set(productIds)];
    if (ids.length === 0) {
      return;
    }
    const leaseUntil = new Date(now.getTime() + LOCK_LEASE_MS);
    const existing = await manager
      .getRepository(InventoryLockEntity)
      .find({ where: { productId: In(ids) } });
    const blocking = existing.filter(
      (lock) => lock.leaseUntil.getTime() > now.getTime() && lock.countId !== countId,
    );
    if (blocking.length > 0) {
      throw conflict(
        ErrorCodes.INVENTORY_LOCKED,
        `Sản phẩm đang được kiểm kê bởi phiếu khác: ${blocking
          .map((lock) => lock.productId)
          .join(', ')}.`,
      );
    }

    for (const productId of ids) {
      const current = existing.find((lock) => lock.productId === productId);
      if (current) {
        await manager.update(
          InventoryLockEntity,
          { productId },
          { countId, leaseUntil, updatedAt: now },
        );
      } else {
        await manager.insert(InventoryLockEntity, {
          productId,
          countId,
          leaseUntil,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  private async releaseLocks(manager: EntityManager, countId: string): Promise<void> {
    await manager.delete(InventoryLockEntity, { countId });
  }

  private normalizeLines(lines: CountLineInputDto[]): CountLineInputDto[] {
    const seen = new Set<string>();
    const normalized = lines.map((line) => {
      if (seen.has(line.productId)) {
        throw unprocessable(
          ErrorCodes.PRODUCT_DUPLICATE,
          `Sản phẩm ${line.productId} xuất hiện nhiều lần trong phiếu kiểm kê.`,
        );
      }
      seen.add(line.productId);
      return line;
    });
    return normalized.sort((a, b) => a.productId.localeCompare(b.productId));
  }

  private assertVersion(entity: StockCountEntity, expectedVersion?: number): void {
    if (expectedVersion !== undefined && expectedVersion !== entity.version) {
      throw conflict(
        ErrorCodes.VERSION_CONFLICT,
        'Phiếu kiểm kê đã được cập nhật bởi yêu cầu khác, vui lòng tải lại.',
      );
    }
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
    return `KK-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
  }
}
