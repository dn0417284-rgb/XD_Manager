import { Injectable } from "@nestjs/common";
import { EntityManager, In } from "typeorm";
import { PaymentAttempt } from "./entities/payment-attempt.entity";
import { Payment } from "../payments/entities/payment.entity";

const openStatuses = ["CREATING", "PENDING", "UNKNOWN"];

@Injectable()
export class AttemptsRepository {
  list(m: EntityManager, paymentId?: string) {
    return m.find(PaymentAttempt, { where: paymentId ? { paymentId } : {} });
  }
  async closeStale(m: EntityManager, now: number) {
    // Include attempts left open by older deployments after payment expiry.
    const closed = m.createQueryBuilder(Payment, "p")
      .select("p.id")
      .where("p.method = :method AND p.status <> :pending", { method: "MOMO", pending: "PENDING" });
    await m.createQueryBuilder().update(PaymentAttempt)
      .set({ status: "FAILED" })
      .where({ status: In(openStatuses) })
      .andWhere(`(createdAt <= :cutoff OR paymentId IN (${closed.getQuery()}))`, {
        ...closed.getParameters(), cutoff: new Date(now - 15 * 60_000).toISOString(),
      })
      .execute();
  }
  due(m: EntityManager, now: number) {
    return m.createQueryBuilder(PaymentAttempt, "a")
      .innerJoin(Payment, "p", "p.id = a.paymentId")
      .where("a.status IN (:...statuses)", { statuses: openStatuses })
      .andWhere("p.method = :method AND p.status = :pending AND p.expiresAt > :now", {
        method: "MOMO", pending: "PENDING", now: new Date(now).toISOString(),
      })
      .andWhere("a.createdAt > :cutoff", { cutoff: new Date(now - 15 * 60_000).toISOString() })
      .andWhere("(a.payUrl IS NULL OR a.payUrl NOT LIKE :fallback)", { fallback: "/momo-sandbox-gateway?%" })
      .andWhere("COALESCE(a.lastQueriedAt, a.createdAt) < :since", { since: new Date(now - 60_000).toISOString() })
      .orderBy("COALESCE(a.lastQueriedAt, a.createdAt)", "ASC")
      .limit(10)
      .getMany();
  }
  find(m: EntityManager, id: string) {
    return m.findOneBy(PaymentAttempt, { id });
  }
  byPayment(m: EntityManager, paymentId: string) {
    return m.findOne(PaymentAttempt, {
      where: { paymentId },
      order: { createdAt: "DESC" },
    });
  }
  byRequest(m: EntityManager, requestId: string) {
    return m.findOneBy(PaymentAttempt, { requestId });
  }
  save(m: EntityManager, value: PaymentAttempt) {
    return m.save(PaymentAttempt, value);
  }
}
