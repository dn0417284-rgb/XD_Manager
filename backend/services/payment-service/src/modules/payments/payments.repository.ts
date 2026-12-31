import { Injectable } from "@nestjs/common";
import { EntityManager } from "typeorm";
import { Payment } from "./entities/payment.entity";
import { Collection } from "./entities/collection.entity";
@Injectable()
export class PaymentsRepository {
  list(m: EntityManager, customerId?: string) {
    return m.find(Payment, { where: customerId ? { customerId } : {} });
  }
  find(m: EntityManager, id: string) {
    return m.findOneBy(Payment, { id });
  }
  byOrder(m: EntityManager, orderId: string) {
    return m.findOneBy(Payment, { orderId });
  }
  save(m: EntityManager, value: Payment) {
    return m.save(Payment, value);
  }
  collections(m: EntityManager, paymentId?: string) {
    return m.find(Collection, { where: paymentId ? { paymentId } : {} });
  }
  collection(m: EntityManager, id: string) {
    return m.findOneBy(Collection, { id });
  }
  byTransaction(m: EntityManager, transactionId: string) {
    return m.findOneBy(Collection, { transactionId });
  }
  saveCollection(m: EntityManager, value: Collection) {
    return m.save(Collection, value);
  }
}
