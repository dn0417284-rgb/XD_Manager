import { Injectable } from "@nestjs/common";
import { EntityManager } from "typeorm";
import { MomoRefund } from "./entities/momo-refund.entity";

@Injectable()
export class MomoRefundsRepository {
  listByPayment(m: EntityManager, paymentId: string) {
    return m.find(MomoRefund, { where: { paymentId }, order: { createdAt: "ASC" } });
  }
  find(m: EntityManager, id: string) {
    return m.findOneBy(MomoRefund, { id });
  }
  save(m: EntityManager, refund: MomoRefund) {
    return m.save(MomoRefund, refund);
  }
}
