import {
  Global,
  Injectable,
  Module,
  OnApplicationShutdown,
} from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import { createPaymentDataSource } from "./data-source";
import { PaymentJournal } from "./payment-journal";
import { PaymentAuthGuard } from "../payment.auth";
import { PaymentsRepository } from "../modules/payments/payments.repository";
import { AttemptsRepository } from "../modules/attempts/attempts.repository";
import { RefundsRepository } from "../modules/refunds/refunds.repository";
import { CodRepository } from "../modules/cod/cod.repository";
import { SettlementsRepository } from "../modules/settlements/settlements.repository";
import { MomoRefundsRepository } from "../modules/refunds/momo-refunds.repository";

@Injectable()
export class PaymentDatabase implements OnApplicationShutdown {
  private tail: Promise<unknown> = Promise.resolve();
  constructor(readonly source: DataSource) {}
  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const next = this.tail.then(work, work);
    this.tail = next.catch(() => undefined);
    return next;
  }
  read<T>(work: (manager: EntityManager) => Promise<T>) {
    return this.enqueue(() => work(this.source.manager));
  }
  write<T>(work: (manager: EntityManager) => Promise<T>) {
    return this.enqueue(() =>
      this.source.transaction(async (manager) => {
        await manager.query(
          "UPDATE payment_write_lock SET version=version+1 WHERE id=1",
        );
        return work(manager);
      }),
    );
  }
  async onApplicationShutdown() {
    await this.tail;
    if (this.source.isInitialized) await this.source.destroy();
  }
}

@Global()
@Module({
  providers: [
    PaymentJournal,
    PaymentAuthGuard,
    PaymentsRepository,
    AttemptsRepository,
    RefundsRepository,
    CodRepository,
    SettlementsRepository,
    MomoRefundsRepository,
    {
      provide: PaymentDatabase,
      useFactory: async () => {
        const source = createPaymentDataSource();
        await source.initialize();

        if (process.env.NODE_ENV === "test")
          await source.runMigrations({ transaction: "each" });
        const runner = source.createQueryRunner();
        let migrated: boolean;
        try {
          migrated = await runner.hasTable("payment_write_lock");
        } finally {
          await runner.release();
        }
        if (!migrated) {
          await source.destroy();
          throw new Error(
            "Payment database has not been migrated. Run npm run migrate:payment.",
          );
        }
        return new PaymentDatabase(source);
      },
    },
  ],
  exports: [
    PaymentDatabase,
    PaymentJournal,
    PaymentAuthGuard,
    PaymentsRepository,
    AttemptsRepository,
    RefundsRepository,
    CodRepository,
    SettlementsRepository,
    MomoRefundsRepository,
  ],
})
export class PaymentDatabaseModule {}
