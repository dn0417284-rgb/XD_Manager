import { ConflictException, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PaymentDatabase } from "../../database/database.module";
import { PaymentJournal } from "../../database/payment-journal";
import { requireRole } from "../../payment.auth";
import type { Actor } from "../../payment.types";
import { PaymentsService } from "../payments/payments.service";
import { PaymentsRepository } from "../payments/payments.repository";
import { CodRepository } from "./cod.repository";
import { CollectCodDto } from "./dto/collect-cod.dto";
@Injectable()
export class CodService {
  constructor(
    private readonly db: PaymentDatabase,
    private readonly repo: CodRepository,
    private readonly payments: PaymentsService,
    private readonly paymentRepo: PaymentsRepository,
    private readonly journal: PaymentJournal,
  ) {}
  collect(id: string, dto: CollectCodDto, actor: Actor) {
    requireRole(actor, "INTERNAL");
    return this.db.write(async (m) => {
      const p = await this.payments.accessible(m, id, actor);
      if (p.method !== "COD")
        throw new ConflictException("Không phải thanh toán COD.");
      const old = await this.repo.byReference(m, dto.reference);
      if (old) {
        if (old.paymentId !== id || old.amount !== dto.amount)
          throw new ConflictException("Mã thu hộ đã được sử dụng.");
        return old;
      }
      if (p.status !== "PENDING" || dto.amount !== p.amount)
        throw new ConflictException(
          "Số tiền hoặc trạng thái COD không hợp lệ.",
        );
      const collection = await this.repo.save(m, {
        id: randomUUID(),
        paymentId: id,
        transactionId: `COD:${dto.reference}`,
        amount: dto.amount,
        disposition: "APPLIED",
        createdAt: new Date().toISOString(),
      });
      p.status = "PAID";
      await this.paymentRepo.save(m, p);
      await this.journal.record(
        m,
        "payment.paid",
        id,
        { orderId: p.orderId, collection },
        actor,
      );
      return collection;
    });
  }
}
