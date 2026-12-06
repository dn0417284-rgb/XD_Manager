import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { internalAuthHeaders } from '../../../../../shared/internal-auth';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';
import { ReceiptEntity } from '../../modules/receipts/receipts.entity';
import { OutboxMessageEntity } from '../entities/outbox-message.entity';

const POLL_INTERVAL_MS = 5_000;
const BATCH_SIZE = 20;
const LEASE_MS = 60_000;
const MAX_ATTEMPTS = 10;
const BASE_BACKOFF_MS = 5_000;
const MAX_BACKOFF_MS = 5 * 60_000;
const RECEIPT_CONFIRMED_EVENT = 'RECEIPT_CONFIRMED';
const INVENTORY_DEFAULT_PORT = 3003;

/**
 * Worker outbox gửi HTTP nội bộ (at-least-once) tới service đích.
 * Claim bằng lease + SKIP LOCKED để nhiều instance không xử lý trùng một bản ghi.
 * Gửi lại cùng operationId nên phía nhận phải idempotent; khi cộng kho thành công
 * (event RECEIPT_CONFIRMED) thì chuyển phiếu nhập sang CONFIRMED trong cùng transaction.
 */
@Injectable()
export class OutboxDispatcherService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxDispatcherService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(OutboxMessageEntity)
    private readonly outbox: Repository<OutboxMessageEntity>,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.tick();
    }, POLL_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private async tick(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    try {
      const messages = await this.claimBatch();
      for (const message of messages) {
        await this.deliver(message);
      }
    } catch (error) {
      this.logger.error(`Lỗi vòng lặp outbox: ${this.describe(error)}`);
    } finally {
      this.busy = false;
    }
  }

  private async claimBatch(): Promise<OutboxMessageEntity[]> {
    return this.dataSource.transaction(async (manager) => {
      const now = new Date();
      const rows = await manager
        .getRepository(OutboxMessageEntity)
        .createQueryBuilder('msg')
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .where('msg.status = :status', { status: 'PENDING' })
        .andWhere('msg.nextAttemptAt <= :now', { now })
        .andWhere('(msg.leaseUntil IS NULL OR msg.leaseUntil < :now)', { now })
        .orderBy('msg.nextAttemptAt', 'ASC')
        .take(BATCH_SIZE)
        .getMany();

      if (rows.length === 0) {
        return [];
      }

      await manager
        .getRepository(OutboxMessageEntity)
        .createQueryBuilder()
        .update(OutboxMessageEntity)
        .set({ leaseUntil: new Date(now.getTime() + LEASE_MS), updatedAt: now })
        .whereInIds(rows.map((row) => row.id))
        .execute();

      return rows;
    });
  }

  private async deliver(message: OutboxMessageEntity): Promise<void> {
    try {
      const origin = serviceOrigin(message.targetService, INVENTORY_DEFAULT_PORT);
      const target = new URL(message.targetPath, origin);
      const response = await serviceFetch(target, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
        body: JSON.stringify(message.payload ?? {}),
      });
      if (!response.ok) {
        throw new Error(`dịch vụ ${message.targetService} trả HTTP ${response.status}`);
      }
      await this.markDelivered(message);
    } catch (error) {
      await this.markFailed(message, this.describe(error));
    }
  }

  private async markDelivered(message: OutboxMessageEntity): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const now = new Date();

      if (message.eventType === RECEIPT_CONFIRMED_EVENT) {
        await manager
          .getRepository(ReceiptEntity)
          .createQueryBuilder()
          .update(ReceiptEntity)
          .set({
            status: 'CONFIRMED',
            confirmedAt: now,
            updatedAt: now,
            version: () => 'version + 1',
          })
          .where('id = :id AND status = :status', {
            id: message.aggregateId,
            status: 'CONFIRMING',
          })
          .execute();
      }

      await manager
        .getRepository(OutboxMessageEntity)
        .createQueryBuilder()
        .update(OutboxMessageEntity)
        .set({ status: 'SENT', deliveredAt: now, leaseUntil: null, lastError: null, updatedAt: now })
        .where('id = :id', { id: message.id })
        .execute();
    });
  }

  private async markFailed(message: OutboxMessageEntity, errorMessage: string): Promise<void> {
    const attempts = message.attemptCount + 1;
    const now = new Date();
    const terminal = attempts >= MAX_ATTEMPTS;
    const backoff = Math.min(BASE_BACKOFF_MS * 2 ** (attempts - 1), MAX_BACKOFF_MS);

    await this.outbox.update(
      { id: message.id },
      {
        status: terminal ? 'FAILED' : 'PENDING',
        attemptCount: attempts,
        nextAttemptAt: terminal ? message.nextAttemptAt : new Date(now.getTime() + backoff),
        leaseUntil: null,
        lastError: errorMessage.slice(0, 1000),
        updatedAt: now,
      },
    );

    this.logger.warn(
      `Outbox ${message.id} (${message.eventType}) thất bại lần ${attempts}: ${errorMessage}`,
    );
  }

  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
