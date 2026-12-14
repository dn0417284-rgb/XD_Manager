import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';
import { COMMAND_ROUTES, RELAYED_EVENT_TYPES } from './command-routes';
import {
  BATCH_SIZE, LEASE_MS, REQUEST_TIMEOUT_MS, outboxPollMs, workflowsEnabled,
} from './workflows.config';
import { MAX_ATTEMPTS } from './workflow.rules';

interface ClaimedRow {
  id: string;
  event_type: string;
  payload: unknown;
  attempt_count: number;
}

/** 10s, 20s, 40s... tối đa 30 phút. attempt đã được tính khi nhận lệnh. */
export const backoffMs = (attempt: number) => Math.min(10_000 * 2 ** (attempt - 1), 30 * 60_000);

/**
 * Gửi lệnh trong outbox_messages sang inventory/payment. Nhiều worker chạy song song an toàn:
 * SKIP LOCKED + lease nên mỗi lệnh chỉ một worker nhận tại một thời điểm, và Idempotency-Key
 * (commandId) giúp bên nhận bỏ qua lần gửi trùng khi worker chết giữa chừng.
 */
@Injectable()
export class OutboxRelayWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelayWorker.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (!workflowsEnabled()) return;
    this.timer = setInterval(() => void this.tick(), outboxPollMs());
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try { await this.runOnce(); } catch (error) { this.logger.error(`Relay lỗi: ${error}`); } finally { this.running = false; }
  }

  async runOnce(now = new Date()) {
    await this.failExhausted(now);
    const rows = await this.claim(now);
    const result = { delivered: 0, retried: 0, failed: 0 };
    for (const row of rows) {
      const error = await this.send(row);
      if (!error) {
        await this.dataSource.query(
          `UPDATE outbox_messages SET status = 'DELIVERED', delivered_at = ?, lease_until = NULL, last_error = NULL
           WHERE id = ? AND status = 'PENDING'`, [now, row.id],
        );
        result.delivered++;
      } else if (row.attempt_count >= MAX_ATTEMPTS) {
        await this.markFailed(row.id, error);
        result.failed++;
      } else {
        await this.dataSource.query(
          `UPDATE outbox_messages SET next_attempt_at = ?, lease_until = NULL, last_error = ?
           WHERE id = ? AND status = 'PENDING'`,
          [new Date(now.getTime() + backoffMs(row.attempt_count)), error.slice(0, 1000), row.id],
        );
        result.retried++;
      }
    }
    return result;
  }

  /** Lệnh đã hết lượt mà worker chết trước khi ghi kết quả: chuyển FAILED thay vì gửi lần thứ 11. */
  private async failExhausted(now: Date) {
    await this.dataSource.query(
      `UPDATE outbox_messages SET status = 'FAILED', last_error = COALESCE(last_error, 'Hết lượt thử'), lease_until = NULL
       WHERE status = 'PENDING' AND attempt_count >= ? AND (lease_until IS NULL OR lease_until < ?)
         AND event_type IN (${RELAYED_EVENT_TYPES.map(() => '?').join(',')})`,
      [MAX_ATTEMPTS, now, ...RELAYED_EVENT_TYPES],
    );
  }

  private claim(now: Date): Promise<ClaimedRow[]> {
    const types = RELAYED_EVENT_TYPES.map(() => '?').join(',');
    return this.dataSource.transaction(async (manager) => {
      const ids: { id: string }[] = await manager.query(
        `SELECT id FROM outbox_messages
         WHERE status = 'PENDING' AND attempt_count < ? AND next_attempt_at <= ?
           AND (lease_until IS NULL OR lease_until < ?) AND event_type IN (${types})
         ORDER BY next_attempt_at, created_at LIMIT ? FOR UPDATE SKIP LOCKED`,
        [MAX_ATTEMPTS, now, now, ...RELAYED_EVENT_TYPES, BATCH_SIZE],
      );
      if (!ids.length) return [];
      const marks = ids.map(() => '?').join(',');
      const list = ids.map((row) => row.id);
      await manager.query(
        `UPDATE outbox_messages SET lease_until = ?, attempt_count = attempt_count + 1 WHERE id IN (${marks})`,
        [new Date(now.getTime() + LEASE_MS), ...list],
      );
      return manager.query(
        `SELECT id, event_type, payload, attempt_count FROM outbox_messages WHERE id IN (${marks})
         ORDER BY next_attempt_at, created_at`, list,
      );
    });
  }

  private markFailed(id: string, error: string) {
    // Chưa có cảnh báo: chỉ ghi log. Nên nối với hệ thống cảnh báo trước khi chạy thật.
    this.logger.error(`Lệnh ${id} chuyển FAILED: ${error}`);
    return this.dataSource.query(
      `UPDATE outbox_messages SET status = 'FAILED', lease_until = NULL, last_error = ?
       WHERE id = ? AND status = 'PENDING'`, [error.slice(0, 1000), id],
    );
  }

  /** Trả null nếu gửi thành công, ngược lại là mô tả lỗi. */
  private async send(row: ClaimedRow): Promise<string | null> {
    const route = COMMAND_ROUTES[row.event_type];
    if (!route) return `Không có đường gửi cho ${row.event_type}`;
    try {
      const payload = (typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) as Record<string, any>;
      const response = await serviceFetch(new URL(route.path(payload), serviceOrigin(route.service, route.port)), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'idempotency-key': String(payload.commandId ?? row.id),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      return response.ok ? null : `HTTP ${response.status}`;
    } catch (error: any) {
      return String(error?.message ?? error);
    }
  }
}
