import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Actor } from '../../payment.types';
import type { Payment } from './entities/payment.entity';
import { PaymentsRepository } from './payments.repository';

export async function accessiblePayment(
  manager: EntityManager,
  repository: PaymentsRepository,
  id: string,
  actor: Actor,
): Promise<Payment> {
  const payment = await repository.find(manager, id);
  if (!payment) throw new NotFoundException('Không tìm thấy thanh toán.');
  if (actor.role === 'CUSTOMER' && payment.customerId !== actor.id) {
    throw new ForbiddenException('Không sở hữu thanh toán.');
  }
  return payment;
}
