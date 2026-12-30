import { createHash, randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Decimal } from "decimal.js";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import {
  conflict,
  unprocessable,
  ErrorCodes,
  notFound,
} from "../../common/api-error";
import { publishNotification } from "../../../../../shared/notification-publisher";
import {
  listResponse,
  normalizePagination,
  type ListResponse,
} from "../../common/api-response";
import type { ActorContext } from "../../common/current-actor.decorator";
import { AuditService } from "../../infrastructure/audit/audit.service";
import { OutboxService } from "../../infrastructure/outbox/outbox.service";
import { InventoryLockEntity } from "../counts/counts.entity";
import {
  toBalanceDto,
  toLegacyStockDto,
  toMovementDto,
  isLowStock,
  type CreateOpeningDto,
  type LegacyStockDto,
  type ListBalancesQueryDto,
  type ListMovementsQueryDto,
  type OpeningResultDto,
  type SetMinStockDto,
  type StockBalanceDto,
  type StockMovementDto,
} from "./stock.dto";
import {
  StockBalanceEntity,
  StockMovementEntity,
  StockOperationEntity,
  type MovementType,
  type OperationType,
} from "./stock.entity";

export const STOCK_UPDATED_EVENT = "inventory.stock.updated";
export const REPORTING_EVENTS_PATH = "/internal/v1/events";

export interface BalanceDelta {
  readonly productId: string;
  readonly onHandDelta: string;
  readonly reservedDelta: string;
}

export interface MovementLine {
  readonly productId: string;
  readonly movementType: MovementType;
  readonly onHandDelta: string;
  readonly reservedDelta: string;
  readonly note?: string | null;
}

export interface OperationWriteInput {
  readonly sourceService: string;
  readonly sourceId: string;
  readonly operationType: OperationType;
  readonly reservationId?: string | null;
  readonly result: Record<string, unknown>;
}

export interface OperationWriteResult {
  readonly operationId: string;
  readonly duplicate: boolean;
  readonly existing?: StockOperationEntity;
}

@Injectable()
export class StockService {
  constructor(
    @InjectRepository(StockBalanceEntity)
    private readonly balances: Repository<StockBalanceEntity>,
    @InjectRepository(StockMovementEntity)
    private readonly movements: Repository<StockMovementEntity>,
    @InjectRepository(StockOperationEntity)
    private readonly operations: Repository<StockOperationEntity>,
    private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async listBalances(
    query: ListBalancesQueryDto,
  ): Promise<ListResponse<StockBalanceDto>> {
    const { page, pageSize, skip } = normalizePagination(
      query.page,
      query.pageSize,
    );
    const builder = this.balances.createQueryBuilder("balance");

    const productTerm = query.productId?.trim();
    if (productTerm) {
      builder.andWhere("balance.productId LIKE :productTerm", {
        productTerm: `%${productTerm}%`,
      });
    }
    if (query.lowStock) {
      builder.andWhere(
        "balance.minStock > 0 AND (balance.onHand - balance.reserved) <= balance.minStock",
      );
    }

    const [rows, total] = await builder
      .orderBy("balance.productId", "ASC")
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();

    return listResponse(rows.map(toBalanceDto), { page, pageSize, total });
  }

  async getBalance(productId: string): Promise<StockBalanceDto> {
    const entity = await this.balances.findOne({ where: { productId } });
    if (!entity) {
      throw notFound("Không tìm thấy số dư tồn của sản phẩm.");
    }
    return toBalanceDto(entity);
  }

  async setMinStock(
    productId: string,
    dto: SetMinStockDto,
    actor: ActorContext,
  ): Promise<StockBalanceDto> {
    const entity = await this.ensureBalanceRow(productId);
    if (
      dto.expectedVersion !== undefined &&
      dto.expectedVersion !== entity.version
    ) {
      throw conflict(
        ErrorCodes.VERSION_CONFLICT,
        "Số dư tồn đã thay đổi, vui lòng tải lại.",
      );
    }
    const minStock = new Decimal(dto.minStock).toFixed(3);
    await this.balances.update(
      { productId },
      { minStock, version: entity.version + 1, updatedAt: new Date() },
    );
    await this.audit.record({
      actorId: actor.id,
      action: "balance.set_min_stock",
      entityType: "stock_balance",
      entityId: productId,
      result: "SUCCESS",
      detail: { minStock },
    });
    const saved = await this.balances.findOneOrFail({ where: { productId } });
    return toBalanceDto(saved);
  }

  async listMovements(
    query: ListMovementsQueryDto,
  ): Promise<ListResponse<StockMovementDto>> {
    const { page, pageSize, skip } = normalizePagination(
      query.page,
      query.pageSize,
    );
    const builder = this.movements.createQueryBuilder("movement");

    const productTerm = query.productId?.trim();
    if (productTerm) {
      builder.andWhere(
        "(movement.productId LIKE :productTerm OR movement.note LIKE :productTerm)",
        {
          productTerm: `%${productTerm}%`,
        },
      );
    }
    if (query.operationId) {
      builder.andWhere("movement.operationId = :operationId", {
        operationId: query.operationId,
      });
    }
    if (query.movementType) {
      builder.andWhere("movement.movementType = :movementType", {
        movementType: query.movementType,
      });
    }
    if (query.from) {
      builder.andWhere("movement.occurredAt >= :from", {
        from: new Date(query.from),
      });
    }
    if (query.to) {
      builder.andWhere("movement.occurredAt < :to", { to: new Date(query.to) });
    }

    const [rows, total] = await builder
      .orderBy("movement.occurredAt", "DESC")
      .addOrderBy("movement.id", "ASC")
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();

    return listResponse(rows.map(toMovementDto), { page, pageSize, total });
  }

  async createOpening(
    dto: CreateOpeningDto,
    actor: ActorContext,
  ): Promise<OpeningResultDto> {
    const normalized = this.normalizeOpeningLines(dto);
    const digest = this.digest(
      normalized.map((l) => `${l.productId}:${l.quantity}`),
    );
    const now = new Date();

    return this.dataSource.transaction(async (manager) => {
      const write = await this.writeOperation(manager, {
        sourceService: "inventory",
        sourceId: digest,
        operationType: "OPENING",
        result: { lines: normalized },
      });

      if (write.duplicate && write.existing) {
        const stored = (write.existing.result as { lines?: unknown }).lines;
        return {
          operationId: write.operationId,
          applied: false,
          duplicate: true,
          lines: Array.isArray(stored)
            ? (stored as OpeningResultDto["lines"])
            : normalized,
        };
      }

      await this.applyDeltas(
        manager,
        normalized.map((line) => ({
          productId: line.productId,
          onHandDelta: line.quantity,
          reservedDelta: "0",
        })),
        now,
      );

      for (const line of normalized) {
        if (line.minStock) {
          await manager
            .createQueryBuilder()
            .update(StockBalanceEntity)
            .set({ minStock: line.minStock, updatedAt: now })
            .where("product_id = :productId", { productId: line.productId })
            .execute();
        }
      }

      await this.writeMovements(
        manager,
        write.operationId,
        normalized.map((line) => ({
          productId: line.productId,
          movementType: "OPENING" as MovementType,
          onHandDelta: line.quantity,
          reservedDelta: "0",
          note: dto.note ?? null,
        })),
        now,
      );

      await this.emitStockUpdated(manager, {
        operationId: write.operationId,
        sourceService: "inventory",
        occurredAt: now,
        changes: normalized.map((line) => ({
          productId: line.productId,
          movementType: "OPENING",
          onHandDelta: line.quantity,
          reservedDelta: "0",
        })),
      });

      await this.audit.record(
        {
          actorId: actor.id,
          action: "inventory.opening",
          entityType: "stock_operation",
          entityId: write.operationId,
          result: "SUCCESS",
          detail: { lineCount: normalized.length },
        },
        manager,
      );

      return {
        operationId: write.operationId,
        applied: true,
        duplicate: false,
        lines: normalized,
      };
    });
  }

  async legacyList(): Promise<LegacyStockDto[]> {
    const rows = await this.balances.find({ order: { productId: "ASC" } });
    return rows.map(toLegacyStockDto);
  }

  async publicAvailability(): Promise<{ productId: string; available: string }[]> {
    const rows = await this.balances.find({ order: { productId: "ASC" } });
    return rows.map((row) => ({
      productId: row.productId,
      available: new Decimal(row.onHand).minus(row.reserved).toFixed(3),
    }));
  }

  async getOperationById(operationId: string): Promise<StockOperationEntity> {
    const entity = await this.operations.findOne({
      where: { id: operationId },
    });
    if (!entity) {
      throw notFound("Không tìm thấy lệnh kho.");
    }
    return entity;
  }

  findOperation(
    manager: EntityManager,
    sourceService: string,
    sourceId: string,
    operationType: OperationType,
  ): Promise<StockOperationEntity | null> {
    return manager
      .getRepository(StockOperationEntity)
      .findOne({ where: { sourceService, sourceId, operationType } });
  }

  async lockBalances(
    manager: EntityManager,
    productIds: readonly string[],
  ): Promise<Map<string, StockBalanceEntity>> {
    const sorted = [...new Set(productIds)].sort();
    if (sorted.length === 0) {
      return new Map();
    }
    const rows = await manager
      .getRepository(StockBalanceEntity)
      .createQueryBuilder("balance")
      .setLock("pessimistic_write")
      .where("balance.productId IN (:...ids)", { ids: sorted })
      .orderBy("balance.productId", "ASC")
      .getMany();
    return new Map(rows.map((row) => [row.productId, row]));
  }

  async assertNoInventoryLock(
    manager: EntityManager,
    productIds: readonly string[],
    now: Date,
  ): Promise<void> {
    const ids = [...new Set(productIds)];
    if (ids.length === 0) {
      return;
    }
    const locks = await manager
      .getRepository(InventoryLockEntity)
      .createQueryBuilder("lock")
      .where("lock.productId IN (:...ids)", { ids })
      .andWhere("lock.leaseUntil > :now", { now })
      .getMany();
    if (locks.length > 0) {
      throw conflict(
        ErrorCodes.INVENTORY_LOCKED,
        `Sản phẩm đang được kiểm kê, tạm thời không thể thay đổi tồn: ${locks
          .map((lock) => lock.productId)
          .join(", ")}.`,
        true,
      );
    }
  }

  async applyDeltas(
    manager: EntityManager,
    deltas: readonly BalanceDelta[],
    now: Date,
  ): Promise<void> {
    for (const delta of deltas) {
      const onHand = new Decimal(delta.onHandDelta);
      const reserved = new Decimal(delta.reservedDelta);
      if (onHand.isZero() && reserved.isZero()) {
        continue;
      }
      const result = await manager
        .createQueryBuilder()
        .update(StockBalanceEntity)
        .set({
          onHand: () => "on_hand + :onHandDelta",
          reserved: () => "reserved + :reservedDelta",
          version: () => "version + 1",
          updatedAt: now,
        })
        .where("product_id = :productId", { productId: delta.productId })
        .setParameters({
          onHandDelta: onHand.toFixed(3),
          reservedDelta: reserved.toFixed(3),
        })
        .execute();

      if (!result.affected) {
        if (onHand.isNegative() || reserved.isNegative()) {
          throw unprocessable(
            ErrorCodes.INSUFFICIENT_STOCK,
            `Không đủ tồn cho sản phẩm ${delta.productId}.`,
          );
        }
        await manager.insert(StockBalanceEntity, {
          productId: delta.productId,
          onHand: onHand.toFixed(3),
          reserved: reserved.toFixed(3),
          minStock: "0",
          version: 1,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
  }

  async writeOperation(
    manager: EntityManager,
    input: OperationWriteInput,
  ): Promise<OperationWriteResult> {
    const repository = manager.getRepository(StockOperationEntity);
    const existing = await repository.findOne({
      where: {
        sourceService: input.sourceService,
        sourceId: input.sourceId,
        operationType: input.operationType,
      },
    });
    if (existing) {
      return { operationId: existing.id, duplicate: true, existing };
    }

    const id = randomUUID();
    await repository.insert({
      id,
      sourceService: input.sourceService,
      sourceId: input.sourceId,
      operationType: input.operationType,
      reservationId: input.reservationId ?? null,
      result: input.result,
      createdAt: new Date(),
    });
    return { operationId: id, duplicate: false };
  }

  async writeMovements(
    manager: EntityManager,
    operationId: string,
    lines: readonly MovementLine[],
    now: Date,
  ): Promise<void> {
    if (lines.length === 0) {
      return;
    }
    await manager.insert(
      StockMovementEntity,
      lines.map((line) => ({
        id: randomUUID(),
        operationId,
        productId: line.productId,
        movementType: line.movementType,
        onHandDelta: new Decimal(line.onHandDelta).toFixed(3),
        reservedDelta: new Decimal(line.reservedDelta).toFixed(3),
        note: line.note ?? null,
        occurredAt: now,
      })),
    );
  }

  async emitStockUpdated(
    manager: EntityManager,
    input: {
      operationId: string;
      sourceService: string;
      occurredAt: Date;
      changes: readonly {
        productId: string;
        movementType: MovementType;
        onHandDelta: string;
        reservedDelta: string;
      }[];
    },
  ): Promise<void> {
    await this.outbox.enqueue(manager, {
      aggregateType: "stock_operation",
      aggregateId: input.operationId,
      eventType: STOCK_UPDATED_EVENT,
      targetService: "reporting",
      targetPath: REPORTING_EVENTS_PATH,
      now: input.occurredAt,
      payload: {
        eventId: input.operationId,
        type: STOCK_UPDATED_EVENT,
        aggregateId: input.operationId,
        occurredAt: input.occurredAt.toISOString(),
        schemaVersion: 1,
        sourceService: input.sourceService,
        changes: input.changes.map((change) => ({
          productId: change.productId,
          movementType: change.movementType,
          onHandDelta: new Decimal(change.onHandDelta).toFixed(3),
          reservedDelta: new Decimal(change.reservedDelta).toFixed(3),
        })),
      },
    });
    await this.notifyLowStock(manager, input.changes);
  }

  // Báo cho chủ cửa hàng khi tồn khả dụng vừa chạm ngưỡng tối thiểu (available <= min_stock).
  private async notifyLowStock(
    manager: EntityManager,
    changes: readonly {
      productId: string;
      onHandDelta: string;
      reservedDelta: string;
    }[],
  ): Promise<void> {
    if (changes.length === 0) {
      return;
    }
    const deltas = new Map<string, { onHand: Decimal; reserved: Decimal }>();
    for (const change of changes) {
      const entry = deltas.get(change.productId) ?? {
        onHand: new Decimal(0),
        reserved: new Decimal(0),
      };
      entry.onHand = entry.onHand.plus(change.onHandDelta);
      entry.reserved = entry.reserved.plus(change.reservedDelta);
      deltas.set(change.productId, entry);
    }
    const balances = await manager
      .getRepository(StockBalanceEntity)
      .find({ where: { productId: In([...deltas.keys()]) } });
    for (const balance of balances) {
      if (!isLowStock(balance)) {
        continue;
      }
      const delta = deltas.get(balance.productId);
      const available = new Decimal(balance.onHand).minus(balance.reserved);
      const previousAvailable = delta
        ? available.minus(delta.onHand).plus(delta.reserved)
        : available;
      if (previousAvailable.lte(balance.minStock)) {
        continue; // Đã ở ngưỡng thấp từ trước, tránh gửi thông báo lặp.
      }
      await publishNotification({
        recipientRole: "OWNER",
        type: "LOW_STOCK",
        title: `Sắp hết hàng: ${balance.productId}`,
        message: `Sản phẩm ${balance.productId} chỉ còn ${available.toFixed(3)} khả dụng, đã chạm ngưỡng tối thiểu ${new Decimal(balance.minStock).toFixed(3)}.`,
        link: "/inventory",
      });
    }
  }

  private async ensureBalanceRow(
    productId: string,
  ): Promise<StockBalanceEntity> {
    const existing = await this.balances.findOne({ where: { productId } });
    if (existing) {
      return existing;
    }
    const now = new Date();
    await this.balances.insert({
      productId,
      onHand: "0",
      reserved: "0",
      minStock: "0",
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
    return this.balances.findOneOrFail({ where: { productId } });
  }

  private normalizeOpeningLines(
    dto: CreateOpeningDto,
  ): { productId: string; quantity: string; minStock: string | null }[] {
    const seen = new Set<string>();
    const lines = dto.lines.map((line) => {
      if (seen.has(line.productId)) {
        throw unprocessable(
          ErrorCodes.PRODUCT_DUPLICATE,
          `Sản phẩm ${line.productId} xuất hiện nhiều lần trong phiếu tồn đầu kỳ.`,
        );
      }
      seen.add(line.productId);
      return {
        productId: line.productId,
        quantity: new Decimal(line.quantity).toFixed(3),
        minStock:
          line.minStock !== undefined
            ? new Decimal(line.minStock).toFixed(3)
            : null,
      };
    });
    return lines.sort((a, b) => a.productId.localeCompare(b.productId));
  }

  private digest(parts: string[]): string {
    return createHash("sha256").update(parts.join("|")).digest("hex");
  }
}

export { isLowStock };
