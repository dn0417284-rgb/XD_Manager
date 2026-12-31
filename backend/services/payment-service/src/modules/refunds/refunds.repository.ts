import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Refund } from './entities/refund.entity';
import { RefundAccount } from './entities/refund-account.entity';
@Injectable()
export class RefundsRepository {
  list(m: EntityManager, paymentId?: string) { return m.find(Refund, { where: paymentId ? { paymentId } : {} }); }
  find(m: EntityManager, id: string) { return m.findOneBy(Refund, { id }); }
  byCase(m: EntityManager, caseId: string) { return m.findOneBy(Refund, { caseId }); }
  forCollection(m: EntityManager, collectionId: string) { return m.findBy(Refund, { collectionId }); }
  save(m: EntityManager, value: Refund) { return m.save(Refund, value); }
  accounts(m: EntityManager, customerId: string) { return m.findBy(RefundAccount, { customerId }); }
  account(m: EntityManager, id: string, customerId: string) { return m.findOneBy(RefundAccount, { id, customerId }); }
  saveAccount(m: EntityManager, value: RefundAccount) { return m.save(RefundAccount, value); }
}
