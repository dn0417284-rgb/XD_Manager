import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PaymentDatabase } from '../../database/database.module';
import { PaymentJournal } from '../../database/payment-journal';
import { requireRole } from '../../payment.auth';
import type { Actor } from '../../payment.types';
import { PaymentsService } from '../payments/payments.service';
import { PaymentsRepository } from '../payments/payments.repository';
import { RefundsRepository } from './refunds.repository';
import { Refund } from './entities/refund.entity';
import { CreateRefundAccountDto } from './dto/create-refund-account.dto';
import { CreateRefundDto } from './dto/create-refund.dto';
import { DecideRefundDto } from './dto/decide-refund.dto';
import { ExecuteRefundDto } from './dto/execute-refund.dto';

@Injectable()
export class RefundsService {
  constructor(private readonly db: PaymentDatabase, private readonly repo: RefundsRepository,
    private readonly payments: PaymentsService, private readonly paymentRepo: PaymentsRepository, private readonly journal: PaymentJournal) {}
  accounts(actor: Actor) { requireRole(actor, 'CUSTOMER'); return this.db.read(m => this.repo.accounts(m, actor.id)); }
  addAccount(dto: CreateRefundAccountDto, actor: Actor) {
    requireRole(actor, 'CUSTOMER');
    return this.db.write(async m => {
      const row = await this.repo.saveAccount(m, { id: randomUUID(), customerId: actor.id, ...dto });
      await this.journal.record(m, 'refund_account.created', row.id, { customerId: actor.id }, actor); return row;
    });
  }
  list(actor: Actor) {
    return this.db.read(async m => {
      const refunds = await this.repo.list(m);
      if (actor.role !== 'CUSTOMER') return refunds;
      const ids = new Set((await this.paymentRepo.list(m, actor.id)).map(p => p.id));
      return refunds.filter(r => ids.has(r.paymentId));
    });
  }
  create(dto: CreateRefundDto, actor: Actor) {
    requireRole(actor, 'INTERNAL');
    return this.db.write(async m => {
      const old = await this.repo.byCase(m, dto.caseId);
      if (old) {
        if (old.collectionId !== dto.collectionId || old.amount !== dto.amount || old.bankAccount.id !== dto.accountId || old.reason !== dto.reason)
          throw new ConflictException('caseId đã dùng với dữ liệu khác.');
        return old;
      }
      const c = await this.paymentRepo.collection(m, dto.collectionId);
      if (!c) throw new NotFoundException('Không có khoản thu gốc.');
      const p = await this.payments.accessible(m, c.paymentId, actor);
      const account = await this.repo.account(m, dto.accountId, p.customerId);
      if (!account) throw new BadRequestException('Tài khoản không thuộc khách của đơn.');
      const reserved = (await this.repo.forCollection(m, c.id)).filter(r => r.status !== 'REJECTED').reduce((sum,r) => sum + r.amount, 0);
      if (reserved + dto.amount > c.amount) throw new ConflictException('Tổng tiền hoàn vượt khoản đã thu.');
      const r: Refund = { id: randomUUID(), paymentId: p.id, collectionId: c.id, caseId: dto.caseId, amount: dto.amount,
        reason: dto.reason, bankAccount: { ...account }, status: 'PENDING', createdAt: new Date().toISOString(), simulated: true };
      await this.repo.save(m, r);
      await this.journal.record(m, 'refund.requested', p.id, { refundId: r.id, amount: r.amount }, actor); return r;
    });
  }
  decide(id: string, dto: DecideRefundDto, actor: Actor) {
    requireRole(actor, 'OWNER');
    return this.db.write(async m => {
      const r = await this.repo.find(m, id);
      if (!r) throw new NotFoundException('Không tìm thấy yêu cầu hoàn.');
      const target = dto.approve ? 'APPROVED' : 'REJECTED';
      if (r.status === target) return r;
      if (r.status !== 'PENDING') throw new ConflictException('Yêu cầu đã được xử lý.');
      r.status = target; r.approvedBy = actor.id; r.decisionReason = dto.reason;
      await this.repo.save(m, r);
      await this.journal.record(m, `refund.${target.toLowerCase()}`, r.paymentId, { refundId: id, amount: r.amount }, actor); return r;
    });
  }
  execute(id: string, dto: ExecuteRefundDto, actor: Actor) {
    requireRole(actor, 'OWNER');
    return this.db.write(async m => {
      const r = await this.repo.find(m, id);
      if (!r) throw new NotFoundException('Không tìm thấy yêu cầu hoàn.');
      if (r.status === 'SUCCEEDED') return r;
      if (!['APPROVED','FAILED'].includes(r.status)) throw new ConflictException('OWNER chưa duyệt yêu cầu.');
      r.status = dto.fail ? 'FAILED' : 'SUCCEEDED';
      if (!dto.fail) r.transferRef = `SIMULATED-BANK-${r.id}`;
      await this.repo.save(m, r);
      await this.journal.record(m, `refund.${r.status.toLowerCase()}`, r.paymentId, { refundId: id, amount: r.amount, simulated: true }, actor); return r;
    });
  }
}
