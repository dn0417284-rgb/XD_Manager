import { Injectable } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { Settlement } from './entities/settlement.entity';
import { PaymentEvent } from './entities/payment-event.entity';
import { Audit } from './entities/audit.entity';
@Injectable()
export class SettlementsRepository {
  list(m: EntityManager) { return m.find(Settlement); }
  existing(m: EntityManager, collectionId: string, reference: string) { return m.findOne(Settlement, { where: [{ collectionId }, { reference }] }); }
  save(m: EntityManager, value: Settlement) { return m.save(Settlement, value); }
  audit(m: EntityManager) { return m.find(Audit); }
  events(m: EntityManager) { return m.find(PaymentEvent, { where: { deliveredAt: IsNull() }, order: { occurredAt: 'ASC', id: 'ASC' }, take: 100 }); }
  event(m: EntityManager, id: string) { return m.findOneBy(PaymentEvent, { id }); }
  saveEvent(m: EntityManager, value: PaymentEvent) { return m.save(PaymentEvent, value); }
}
