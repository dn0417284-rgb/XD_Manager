import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ReservationsService } from './reservations.service';

// Quét định kỳ mỗi 1 phút để tự động giải phóng các phiếu giữ hàng đã quá hạn thanh toán/xác nhận.
const SCAN_INTERVAL_MS = 60_000;

@Injectable()
export class ReservationExpiryService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ReservationExpiryService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(private readonly reservations: ReservationsService) {}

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
      const released = await this.reservations.releaseExpired();
      if (released > 0) {
        this.logger.log(`Đã tự động giải phóng ${released} phiếu giữ hàng quá hạn.`);
      }
    } catch (error) {
      this.logger.error(
        `Lỗi vòng lặp giải phóng giữ hàng quá hạn: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.busy = false;
    }
  }
}
