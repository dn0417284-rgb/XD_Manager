import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager } from 'typeorm';
import { ErrorCodes, unprocessable } from '../../common/api-error';
import type { ActorContext } from '../../common/current-actor.decorator';
import { AuditService } from '../../infrastructure/audit/audit.service';
import { OutboxService } from '../../infrastructure/outbox/outbox.service';
import { StockService } from '../stock/stock.service';
import type { MovementType, OperationType } from '../stock/stock.entity';
import { STOCK_UPDATED_EVENT, REPORTING_EVENTS_PATH } from '../stock/stock.service';
import { ApplyStockDocumentDto, type ApplyLineDto, type ApplyResultDto } from './receipts.dto';

export const RECEIPT_APPLIED_EVENT = 'inventory.receipt.applied';

interface ApplyContext {
  readonly sourceService: string;
  readonly sourceId: string;
  readonly operationType: OperationType;
  readonly movementType: MovementType;
  readonly eventNote: string;
  readonly documentLabel: string;
}

/**
 * Áp dụng phiếu nhập/hàng hoàn vào tồn kho — năng lực dùng chung cho Supply (nhập)
 * và Shipping/Returns (hoàn). Idempotent theo operationId; phát sự kiện bất đồng bộ
 * inventory.receipt.applied (Supply) và inventory.stock.updated (Reporting).
 */
@Injectable()
export class InventoryApplyService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly stock: StockService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /** Cộng tồn từ phiếu nhập của Supply (operationId = receipt.id). */
  applyReceipt(dto: ApplyStockDocumentDto): Promise<ApplyResultDto> {
    return this.apply(dto, {
      sourceService: 'supply',
      sourceId: dto.operationId,
      operationType: 'RECEIPT_APPLY',
      movementType: 'RECEIPT',
      eventNote: 'Nhập kho từ phiếu nhập',
      documentLabel: 'phiếu nhập',
    });
  }

  /** Cộng tồn hàng hoàn (operationId = mã case trả hàng do Shipping/Sales gửi). */
  applyReturn(dto: ApplyStockDocumentDto): Promise<ApplyResultDto> {
    return this.apply(dto, {
      sourceService: 'returns',
      sourceId: dto.operationId,
      operationType: 'RETURN_APPLY',
      movementType: 'RETURN',
      eventNote: 'Nhập lại kho hàng hoàn',
      documentLabel: 'hàng hoàn',
    });
  }

  private async apply(
    dto: ApplyStockDocumentDto,
    context: ApplyContext,
  ): Promise<ApplyResultDto> {
    const lines = this.normalizeLines(dto.lines);
    const occurredAt = dto.occurredAt ?? dto.confirmedAt;
    const now = occurredAt ? new Date(occurredAt) : new Date();
    const documentCode = dto.documentCode ?? dto.receiptCode ?? null;

    return this.dataSource.transaction(async (manager) => {
      const write = await this.stock.writeOperation(manager, {
        sourceService: context.sourceService,
        sourceId: context.sourceId,
        operationType: context.operationType,
        result: { documentCode, lines },
      });

      if (write.duplicate && write.existing) {
        return {
          operationId: write.operationId,
          status: 'APPLIED',
          applied: false,
          duplicate: true,
          lines: this.readStoredLines(write.existing.result) ?? lines,
        };
      }

      await this.stock.assertNoInventoryLock(
        manager,
        lines.map((line) => line.productId),
        now,
      );
      await this.stock.lockBalances(
        manager,
        lines.map((line) => line.productId),
      );
      await this.stock.applyDeltas(
        manager,
        lines.map((line) => ({
          productId: line.productId,
          onHandDelta: line.quantity,
          reservedDelta: '0',
        })),
        now,
      );
      await this.stock.writeMovements(
        manager,
        write.operationId,
        lines.map((line) => ({
          productId: line.productId,
          movementType: context.movementType,
          onHandDelta: line.quantity,
          reservedDelta: '0',
          note: context.eventNote,
        })),
        now,
      );

      await this.emitAppliedEvent(manager, context, dto, documentCode, lines, now);
      await this.stock.emitStockUpdated(manager, {
        operationId: write.operationId,
        sourceService: context.sourceService,
        occurredAt: now,
        changes: lines.map((line) => ({
          productId: line.productId,
          movementType: context.movementType,
          onHandDelta: line.quantity,
          reservedDelta: '0',
        })),
      });

      await this.audit.record(
        {
          actorId: null,
          action: `${context.sourceService}.${context.movementType.toLowerCase()}_apply`,
          entityType: 'stock_operation',
          entityId: write.operationId,
          result: 'SUCCESS',
          detail: { documentCode, lineCount: lines.length },
        },
        manager,
      );

      return {
        operationId: write.operationId,
        status: 'APPLIED',
        applied: true,
        duplicate: false,
        lines,
      };
    });
  }

  /** Sự kiện xác nhận áp dụng gửi về Supply; Reporting nhận qua inventory.stock.updated. */
  private async emitAppliedEvent(
    manager: EntityManager,
    context: ApplyContext,
    dto: ApplyStockDocumentDto,
    documentCode: string | null,
    lines: readonly { productId: string; quantity: string }[],
    now: Date,
  ): Promise<void> {
    if (context.operationType !== 'RECEIPT_APPLY') {
      return;
    }
    await this.outbox.enqueue(manager, {
      aggregateType: 'receipt',
      aggregateId: dto.operationId,
      eventType: RECEIPT_APPLIED_EVENT,
      targetService: 'supply',
      targetPath: '/internal/v1/events',
      now,
      payload: {
        eventId: dto.operationId,
        type: RECEIPT_APPLIED_EVENT,
        aggregateId: dto.operationId,
        occurredAt: now.toISOString(),
        schemaVersion: 1,
        sourceService: 'inventory',
        documentCode,
        lines: lines.map((line) => ({
          productId: line.productId,
          quantity: new Decimal(line.quantity).toFixed(3),
        })),
      },
    });
  }

  private normalizeLines(lines: ApplyLineDto[]): { productId: string; quantity: string }[] {
    const seen = new Set<string>();
    const normalized = lines.map((line) => {
      if (seen.has(line.productId)) {
        throw unprocessable(
          ErrorCodes.PRODUCT_DUPLICATE,
          `Sản phẩm ${line.productId} xuất hiện nhiều lần trong chứng từ.`,
        );
      }
      seen.add(line.productId);
      return { productId: line.productId, quantity: new Decimal(line.quantity).toFixed(3) };
    });
    return normalized.sort((a, b) => a.productId.localeCompare(b.productId));
  }

  private readStoredLines(
    result: object | null,
  ): { productId: string; quantity: string }[] | null {
    const stored = (result as { lines?: unknown } | null)?.lines;
    if (!Array.isArray(stored)) {
      return null;
    }
    return stored as { productId: string; quantity: string }[];
  }
}
