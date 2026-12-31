import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { PaymentEvent } from '../modules/settlements/entities/payment-event.entity';
import { Audit } from '../modules/settlements/entities/audit.entity';
import type { Actor } from '../payment.types';
@Injectable()
export class PaymentJournal {
  async record(m: EntityManager, type: string, aggregateId: string, payload: unknown, actor: Actor) {
    const at = new Date().toISOString();
    await m.save(PaymentEvent, { id: randomUUID(), type, aggregateId, occurredAt: at, payload });
    await m.insert(Audit, { id: randomUUID(), actorId: actor.id, action: type, entityId: aggregateId, at });
  }
}
