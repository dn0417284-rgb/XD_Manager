import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PublicServiceUnavailableException } from "../../../shared/http-exception.filter";
import { PaymentsService } from "./modules/payments/payments.service";
import { AttemptsService } from "./modules/attempts/attempts.service";
@Injectable()
export class PaymentWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;
  private stopped = false;
  constructor(
    private readonly payments: PaymentsService,
    private readonly attempts: AttemptsService,
  ) {}
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    const run = () => {
      if (this.running || this.stopped) return;
      this.running = this.tick()
        .catch(() => console.error("Payment worker failed; will retry."))
        .finally(() => {
          this.running = undefined;
        });
    };
    run();
    this.timer = setInterval(run, 60000);
    this.timer.unref();
  }
  private async tick() {
    await this.payments.expire();
    if (this.attempts.momo.mode !== "momo-sandbox") return;
    for (const a of await this.attempts.candidates()) {
      if (this.stopped) break;
      if (!(await this.attempts.markQueried(a.id))) continue;
      try {
        await this.attempts.query(a.id, { id: "worker", role: "INTERNAL" });
      } catch (error) {
        // The adapter already logs transport failures.
        if (!(error instanceof PublicServiceUnavailableException)) {
          console.error("MoMo query processing failed", {
            attemptId: a.id, error: error instanceof Error ? error.name : "unknown",
          });
        }
      }
    }
  }
  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }
}
