import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { EntityManager, LessThanOrEqual } from "typeorm";
import { PaymentDatabase } from "../../database/database.module";
import { PaymentJournal } from "../../database/payment-journal";
import { requireRole } from "../../payment.auth";
import type { Actor } from "../../payment.types";
import { Payment } from "./entities/payment.entity";
import { PaymentsRepository } from "./payments.repository";
import { AttemptsRepository } from "../attempts/attempts.repository";
import { RefundsRepository } from "../refunds/refunds.repository";
import { CreatePaymentDto } from "./dto/create-payment.dto";
import { CancelPaymentDto } from "./dto/cancel-payment.dto";
import { accessiblePayment } from "./payment-access";

@Injectable()
export class PaymentsService {
  constructor(
    private readonly db: PaymentDatabase,
    private readonly repo: PaymentsRepository,
    private readonly attempts: AttemptsRepository,
    private readonly refunds: RefundsRepository,
    private readonly journal: PaymentJournal,
  ) {}

  async accessible(
    m: EntityManager,
    id: string,
    actor: Actor,
  ): Promise<Payment> {
    return accessiblePayment(m, this.repo, id, actor);
  }
  list(actor: Actor) {
    return this.db.read((m) =>
      this.repo.list(m, actor.role === "CUSTOMER" ? actor.id : undefined),
    );
  }
  detail(id: string, actor: Actor) {
    return this.db.read(async (m) => ({
      ...(await this.accessible(m, id, actor)),
      provider: process.env.PAYMENT_PROVIDER ?? "mock",
      attempts: await this.attempts.list(m, id),
      collections: await this.repo.collections(m, id),
      refunds: await this.refunds.list(m, id),
    }));
  }
  create(dto: CreatePaymentDto, actor: Actor) {
    requireRole(actor, "INTERNAL");
    return this.db.write(async (m) => {
      const existing = await this.repo.byOrder(m, dto.orderId);
      if (existing) {
        if (
          existing.amount !== dto.amount ||
          existing.customerId !== dto.customerId ||
          existing.method !== dto.method
        )
          throw new ConflictException("Đơn đã có thanh toán với dữ liệu khác.");
        return existing;
      }
      const payment: Payment = {
        id: randomUUID(),
        ...dto,
        status: "PENDING",
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      };
      await this.repo.save(m, payment);
      await this.journal.record(
        m,
        "payment.created",
        payment.id,
        payment,
        actor,
      );
      return payment;
    });
  }
  completeForOrder(orderId: string, actor: Actor, confirmedBy?: string) {
    requireRole(actor, "INTERNAL");
    return this.db.write(async (m) => {
      const payment = await this.repo.byOrder(m, orderId);
      if (!payment)
        throw new NotFoundException("Không tìm thấy thanh toán cho đơn.");

      if (payment.method === "COD") {
        if (payment.status === "PAID") return payment;
        if (payment.status !== "PENDING")
          throw new ConflictException(
            "Không thể hoàn tất COD ở trạng thái thanh toán hiện tại.",
          );
        payment.status = "PAID";
        await this.repo.save(m, payment);
        await this.journal.record(
          m,
          "payment.paid",
          payment.id,
          { orderId, method: "COD", source: "owner.cod_collection_confirmed", confirmedBy: confirmedBy ?? null },
          actor,
        );
        return payment;
      }

      if (payment.status !== "PAID")
        throw new ConflictException(
          "Đơn chỉ được hoàn tất sau khi thanh toán trực tuyến thành công.",
        );
      return payment;
    });
  }
  refundCodForOrder(orderId: string, reference: string, actor: Actor) {
    requireRole(actor, "INTERNAL");
    return this.db.write(async (m) => {
      const payment = await this.repo.byOrder(m, orderId);
      if (!payment) throw new NotFoundException("Payment not found for order.");
      if (payment.method !== "COD" && payment.method !== "MOMO") throw new ConflictException("Payment method does not support manual transfer refund confirmation.");
      if (payment.status === "REFUNDED") return payment;
      if (payment.status !== "PAID") throw new ConflictException("Payment must be collected before it can be refunded.");
      payment.status = "REFUNDED";
      await this.repo.save(m, payment);
      await this.journal.record(m, "payment.refunded", payment.id, { orderId, method: payment.method, reference, channel: "manual-bank-transfer" }, actor);
      return payment;
    });
  }
  close(id: string, dto: CancelPaymentDto, actor: Actor) {
    requireRole(actor, "INTERNAL");
    return this.db.write(async (m) => {
      const p = await this.accessible(m, id, actor);
      if (p.status === "REFUNDED")
        throw new ConflictException("Khoản thanh toán đã được hoàn tiền.");
      if (p.status === "PAID")
        throw new ConflictException(
          "Đã thu tiền: cần yêu cầu hoàn được phê duyệt.",
        );
      if (p.status !== "CANCELLED") {
        p.status = "CANCELLED";
        await this.repo.save(m, p);
        await this.journal.record(
          m,
          "payment.cancelled",
          id,
          { orderId: p.orderId, reason: dto.reason },
          actor,
        );
      }
      return p;
    });
  }
  getByOrder(orderId: string) {
    return this.db.read(async (m) => {
      const payment = await this.repo.byOrder(m, orderId);
      if (!payment)
        throw new NotFoundException("Không tìm thấy thanh toán cho đơn.");
      return payment;
    });
  }
  customerPayment(orderId: string, actor: Actor) {
    requireRole(actor, "CUSTOMER");
    return this.db.read(async (m) => {
      const payment = await this.repo.byOrder(m, orderId);
      if (!payment)
        throw new NotFoundException("Không tìm thấy thanh toán cho đơn.");
      await this.accessible(m, payment.id, actor);
      const attempt = await this.attempts.byPayment(m, payment.id);
      return {
        ...payment,
        attempt: attempt
          ? {
              id: attempt.id,
              status: attempt.status,
              payUrl: attempt.payUrl ?? null,
            }
          : null,
      };
    });
  }
  cancelByOrder(orderId: string, dto: CancelPaymentDto, actor: Actor) {
    requireRole(actor, "INTERNAL");
    return this.getByOrder(orderId).then((payment) =>
      this.close(payment.id, dto, actor),
    );
  }
  expire() {
    return this.db.write(async (m) => {
      const now = Date.now();
      const expired = await m.findBy(Payment, {
        method: "MOMO", status: "PENDING",
        expiresAt: LessThanOrEqual(new Date(now).toISOString()),
      });
      for (const p of expired) {
        p.status = "EXPIRED";
        await this.repo.save(m, p);
        await this.journal.record(
          m,
          "payment.expired",
          p.id,
          { orderId: p.orderId },
          { id: "worker", role: "INTERNAL" },
        );
      }
      await this.attempts.closeStale(m, now);
    });
  }
}
