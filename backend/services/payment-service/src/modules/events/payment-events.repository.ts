import { Injectable } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { PaymentEvent } from '../settlements/entities/payment-event.entity';

@Injectable()
export class PaymentEventsRepository {
  pending(manager: EntityManager) {
    return manager.find(PaymentEvent, {
      where: { deliveredAt: IsNull() },
      order: { occurredAt: 'ASC', id: 'ASC' },
      take: 100,
    });
  }

  find(manager: EntityManager, id: string) {
    return manager.findOneBy(PaymentEvent, { id });
  }

  save(manager: EntityManager, event: PaymentEvent) {
    return manager.save(PaymentEvent, event);
  }
}
