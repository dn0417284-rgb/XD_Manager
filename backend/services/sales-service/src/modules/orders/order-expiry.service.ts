import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { OrdersService } from './orders.service';

// Quét định kỳ mỗi 1 phút để tự hủy các đơn thanh toán online (MoMo) còn chờ thanh toán quá hạn.
const SCAN_INTERVAL_MS = 60_000;

@Injectable()
export class OrderExpiryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OrderExpiryService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(private readonly orders: OrdersService) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      void this.tick();
    }, SCAN_INTERVAL_MS);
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
      const cancelled = await this.orders.autoCancelExpiredOnlineOrders();
      if (cancelled > 0) {
        this.logger.log(`Đã tự hủy ${cancelled} đơn chờ thanh toán online quá hạn.`);
      }
    } catch (error) {
      this.logger.error(
        `Lỗi vòng lặp hủy đơn chờ thanh toán quá hạn: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.busy = false;
    }
  }
}
