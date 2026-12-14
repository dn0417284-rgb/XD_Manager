import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OrderActions } from './order-actions';
import { BATCH_SIZE, deadlinePollMs, workflowsEnabled } from './workflows.config';
import { ACCEPTANCE_DAYS, STATUS } from './workflow.rules';

/** Đơn online quá hạn thanh toán, hoặc đơn COD quá hạn xác nhận. */
const OVERDUE = `(
  (status = 'AWAITING_PAYMENT' AND payment_method = 'ONLINE' AND payment_deadline IS NOT NULL AND payment_deadline < ?)
  OR (status = 'AWAITING_CONFIRMATION' AND payment_method = 'COD' AND confirmation_deadline IS NOT NULL AND confirmation_deadline < ?)
)`;

/** Đã giao, hết hạn nghiệm thu, và không còn case trả hàng nào chưa đóng (kể cả đã từ chối nhưng chưa đóng). */
const ACCEPTABLE = `(
  status = 'DELIVERED'
  AND COALESCE(acceptance_deadline, delivered_at + INTERVAL ${ACCEPTANCE_DAYS} DAY) <= ?
  AND NOT EXISTS (SELECT 1 FROM return_requests r WHERE r.order_id = orders.id AND r.active_flag = 1)
)`;

@Injectable()
export class DeadlineMonitorWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DeadlineMonitorWorker.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly dataSource: DataSource, private readonly actions: OrderActions) {}

  onModuleInit() {
    if (!workflowsEnabled()) return;
    this.timer = setInterval(() => void this.tick(), deadlinePollMs());
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try { await this.runOnce(); } catch (error) { this.logger.error(`Deadline monitor lỗi: ${error}`); } finally { this.running = false; }
  }

  /** Mỗi đơn một transaction: đơn lỗi không chặn đơn khác. Khóa dòng và kiểm tra lại điều kiện nên chạy song song vẫn an toàn. */
  async runOnce(now = new Date()) {
    const cancelled = await this.each(
      OVERDUE, [now, now], (manager, order, reason) => this.actions.cancelOverdue(manager, order, reason, now),
      (order) => (order.payment_method === 'ONLINE' ? 'Quá hạn thanh toán.' : 'Quá hạn xác nhận.'),
    );
    const completed = await this.each(
      ACCEPTABLE, [now],
      (manager, order) => this.actions.transition(
        manager, order, STATUS.COMPLETED, 'DEADLINE', 'Hết hạn nghiệm thu, tự động hoàn tất.', ', accepted_at = ?', [now],
      ),
      () => '',
    );
    return { cancelled, completed };
  }

  private async each(
    where: string, params: any[],
    apply: (manager: any, order: any, reason: string) => Promise<unknown>,
    reasonOf: (order: any) => string,
  ) {
    const candidates: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM orders WHERE ${where} ORDER BY created_at LIMIT ?`, [...params, BATCH_SIZE],
    );
    let done = 0;
    for (const { id } of candidates) {
      try {
        const changed = await this.dataSource.transaction(async (manager) => {
          const order = await this.actions.lockOrder(manager, id, `AND ${where}`, params);
          if (!order) return false; // worker khác đã xử lý, hoặc không còn đủ điều kiện
          await apply(manager, order, reasonOf(order));
          return true;
        });
        if (changed) done++;
      } catch (error) {
        this.logger.error(`Không xử lý được đơn ${id}: ${error}`);
      }
    }
    return done;
  }
}
