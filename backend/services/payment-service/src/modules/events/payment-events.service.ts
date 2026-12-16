import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentDatabase } from '../../database/database.module';
import { requireRole } from '../../payment.auth';
import type { Actor } from '../../payment.types';
import { PaymentEventsRepository } from './payment-events.repository';

@Injectable()
export class PaymentEventsService {
  constructor(
    private readonly db: PaymentDatabase,
    private readonly repo: PaymentEventsRepository,
  ) {}

  list(actor: Actor) {
    requireRole(actor, 'INTERNAL');
    return this.db.read((manager) => this.repo.pending(manager));
  }

  acknowledge(id: string, actor: Actor) {
    requireRole(actor, 'INTERNAL');
    return this.db.write(async (manager) => {
      const event = await this.repo.find(manager, id);
      if (!event) throw new NotFoundException('Không tìm thấy sự kiện.');
      event.deliveredAt ??= new Date().toISOString();
      return this.repo.save(manager, event);
    });
  }
}
