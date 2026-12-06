import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { isDuplicateEntryError } from '../../common/duplicate-error';
import { AuditService } from '../../infrastructure/audit/audit.service';
import { InboxMessageEntity } from '../../infrastructure/entities/inbox-message.entity';
import { ReceiptEntity } from '../receipts/receipts.entity';
import type { EventAckDto, IncomingEventDto } from './events.dto';

/** Sự kiện inventory-service phát khi đã cộng tồn cho phiếu nhập. */
export const RECEIPT_APPLIED_EVENT = 'inventory.receipt.applied';
const INVENTORY_SOURCE = 'inventory';

/**
 * Inbox của Supply: nhận sự kiện nội bộ, chống trùng qua bảng inbox_messages
 * (unique source + event_id) để bảo đảm at-least-once vẫn xử lý đúng một lần.
 * Sự kiện inventory.receipt.applied là xác nhận kho đã áp dụng phiếu nhập; khi nhận,
 * bảo đảm phiếu nhập đã chuyển CONFIRMED (lưới an toàn nếu bước đánh dấu trước đó chưa chạy).
 */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectRepository(InboxMessageEntity)
    private readonly inbox: Repository<InboxMessageEntity>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async handle(dto: IncomingEventDto): Promise<EventAckDto> {
    const source = dto.sourceService?.trim() || INVENTORY_SOURCE;
    const now = new Date();
    const inboxId = randomUUID();

    try {
      await this.inbox.insert({
        id: inboxId,
        source,
        eventId: dto.eventId,
        eventType: dto.type,
        payload: dto,
        status: 'RECEIVED',
        receivedAt: now,
        processedAt: null,
      });
    } catch (error) {
      if (isDuplicateEntryError(error)) {
        return { eventId: dto.eventId, type: dto.type, processed: false, duplicate: true };
      }
      throw error;
    }

    const processed =
      dto.type === RECEIPT_APPLIED_EVENT
        ? await this.confirmReceiptIfPending(dto.aggregateId, now)
        : false;

    await this.inbox.update(
      { id: inboxId },
      { status: processed ? 'PROCESSED' : 'IGNORED', processedAt: new Date() },
    );

    await this.audit.record({
      actorId: null,
      action: `inbox.${dto.type}`,
      entityType: 'inbox_message',
      entityId: inboxId,
      result: 'SUCCESS',
      detail: {
        source,
        eventId: dto.eventId,
        aggregateId: dto.aggregateId,
        lineCount: dto.lines?.length ?? 0,
      },
    });

    return { eventId: dto.eventId, type: dto.type, processed, duplicate: false };
  }

  /** Lưới an toàn: nếu phiếu nhập còn CONFIRMING thì chốt CONFIRMED theo xác nhận của kho. */
  private async confirmReceiptIfPending(receiptId: string, now: Date): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ReceiptEntity);
      const receipt = await repository.findOne({ where: { id: receiptId } });
      if (!receipt || receipt.status !== 'CONFIRMING') {
        return false;
      }
      await repository
        .createQueryBuilder()
        .update(ReceiptEntity)
        .set({
          status: 'CONFIRMED',
          confirmedAt: now,
          updatedAt: now,
          version: () => 'version + 1',
        })
        .where('id = :id AND status = :status', { id: receiptId, status: 'CONFIRMING' })
        .execute();
      this.logger.log(`Phiếu nhập ${receiptId} chốt CONFIRMED theo xác nhận từ kho.`);
      return true;
    });
  }
}
