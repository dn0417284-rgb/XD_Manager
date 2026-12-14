import { Injectable } from "@nestjs/common";
import { EntityManager } from "typeorm";
import { PaymentAttempt } from "./entities/payment-attempt.entity";
@Injectable()
export class AttemptsRepository {
  list(m: EntityManager, paymentId?: string) {
    return m.find(PaymentAttempt, { where: paymentId ? { paymentId } : {} });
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
