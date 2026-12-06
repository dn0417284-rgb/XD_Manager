import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PaymentDatabase } from '../../database/database.module';
import { PaymentJournal } from '../../database/payment-journal';
import { requireRole } from '../../payment.auth';
import type { Actor } from '../../payment.types';
import { PaymentsRepository } from '../payments/payments.repository';
import { SettlementsRepository } from './settlements.repository';
import { CreateSettlementDto } from './dto/create-settlement.dto';
@Injectable()
export class SettlementsService {
  constructor(private readonly db: PaymentDatabase, private readonly repo: SettlementsRepository,
    private readonly payments: PaymentsRepository, private readonly journal: PaymentJournal) {}
  create(dto: CreateSettlementDto, actor: Actor) {
    requireRole(actor, 'OWNER');
    return this.db.write(async m => {
      const c = await this.payments.collection(m, dto.collectionId);
      if (!c || (await this.payments.find(m, c.paymentId))?.method !== 'COD') throw new BadRequestException('Không tìm thấy khoản COD.');
      const old = await this.repo.existing(m, dto.collectionId, dto.reference);
      if (old) {
        if (old.collectionId !== dto.collectionId || old.reference !== dto.reference || old.fee !== dto.fee || old.netAmount !== dto.netAmount)
          throw new ConflictException('Khoản đối soát đã tồn tại với dữ liệu khác.');
        return old;
      }
      if (dto.netAmount + dto.fee !== c.amount) throw new ConflictException('Tiền thực nhận + phí không khớp tiền thu hộ.');
      const row = await this.repo.save(m, { id: randomUUID(), ...dto, grossAmount: c.amount, createdAt: new Date().toISOString() });
      await this.journal.record(m, 'cod.settled', c.paymentId, row, actor); return row;
    });
  }
  reconciliation(actor: Actor) {
    requireRole(actor, 'OWNER');
    return this.db.read(async m => {
      const payments = await this.payments.list(m), collections = await this.payments.collections(m), settlements = await this.repo.list(m);
      return { reviewCollections: collections.filter(c => c.disposition !== 'APPLIED'),
        unsettledCod: collections.filter(c => payments.find(p => p.id === c.paymentId)?.method === 'COD' && !settlements.some(s => s.collectionId === c.id)),
        settlements, audit: await this.repo.audit(m) };
    });
  }
  events(actor: Actor) { requireRole(actor, 'INTERNAL'); return this.db.read(m => this.repo.events(m)); }
  ack(id: string, actor: Actor) {
    requireRole(actor, 'INTERNAL');
    return this.db.write(async m => {
      const event = await this.repo.event(m, id);
      if (!event) throw new NotFoundException('Không tìm thấy sự kiện.');
      event.deliveredAt ??= new Date().toISOString(); return this.repo.saveEvent(m, event);
    });
  }
}
