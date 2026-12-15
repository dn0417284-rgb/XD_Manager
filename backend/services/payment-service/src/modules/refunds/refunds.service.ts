import { BadGatewayException, BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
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
import { MomoRefundDto } from './dto/momo-refund.dto';
import { MomoRefundsRepository } from './momo-refunds.repository';
import { MomoRefund } from './entities/momo-refund.entity';
import { MomoAdapter } from '../../integrations/momo/momo.adapter';

@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);
  constructor(private readonly db: PaymentDatabase, private readonly repo: RefundsRepository,
    private readonly payments: PaymentsService, private readonly paymentRepo: PaymentsRepository, private readonly journal: PaymentJournal,
    private readonly momoRefunds: MomoRefundsRepository, private readonly momo: MomoAdapter) {}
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

  async refundMomo(dto: MomoRefundDto, actor: Actor) {
    requireRole(actor, 'OWNER', 'INTERNAL');
    if (this.momo.mode !== 'momo-sandbox') {
      throw new ConflictException('Hoàn tiền MoMo chỉ khả dụng khi PAYMENT_PROVIDER=momo-sandbox.');
    }

    const prepared = await this.db.write(async m => {
      const payment = await this.paymentRepo.byOrder(m, dto.orderId);
      if (!payment) throw new NotFoundException('Không tìm thấy khoản thanh toán cho đơn hàng.');
      if (payment.method !== 'MOMO') throw new ConflictException('Đơn hàng không thanh toán bằng MoMo.');
      if (payment.status !== 'PAID' && payment.status !== 'REFUNDED') {
        throw new ConflictException('Chỉ hoàn được khoản MoMo đã thanh toán thành công.');
      }

      const collections = (await this.paymentRepo.collections(m, payment.id)).filter(c => c.disposition === 'APPLIED');
      if (collections.length !== 1) {
        throw new ConflictException('Không xác định được duy nhất giao dịch MoMo đã thu tiền; cần đối soát thủ công.');
      }
      const collection = collections[0];
      const match = /^MOMO:(\d+)$/.exec(collection.transactionId);
      const transId = match ? Number(match[1]) : NaN;
      if (!Number.isSafeInteger(transId) || transId <= 0) {
        throw new ConflictException('Mã giao dịch MoMo gốc không hợp lệ; cần đối soát thủ công.');
      }

      const prior = await this.momoRefunds.listByPayment(m, payment.id);
      const sameRequest = prior.find(r => r.amount === dto.refundAmount && r.description === dto.description && r.status !== 'FAILED');
      if (sameRequest?.status === 'SUCCEEDED') {
        return { refund: sameRequest, payment, collection, transId, fresh: false };
      }
      const unresolved = prior.find(r => r.status === 'PENDING' || r.status === 'UNKNOWN');
      if (unresolved && unresolved.id !== sameRequest?.id) {
        throw new ConflictException('Đơn đang có lệnh hoàn chưa xác định kết quả; hãy đối soát lệnh đó trước khi tạo lệnh mới.');
      }
      const reservedAmount = prior.filter(r => r.status === 'SUCCEEDED' || r.status === 'PENDING' || r.status === 'UNKNOWN')
        .reduce((total, refund) => total + refund.amount, 0);
      if (!sameRequest && reservedAmount + dto.refundAmount > collection.amount) {
        throw new ConflictException('Tổng số tiền hoàn vượt số tiền MoMo đã thu.');
      }
      const now = new Date().toISOString();
      const refund: MomoRefund = sameRequest ?? {
        id: randomUUID(),
        orderId: payment.orderId,
        paymentId: payment.id,
        collectionId: collection.id,
        refundOrderId: `RF-${Date.now()}-${randomUUID()}`,
        requestId: randomUUID(),
        originalTransId: String(transId),
        amount: dto.refundAmount,
        description: dto.description,
        status: 'PENDING',
        createdAt: now,
        updatedAt: now,
      };
      refund.status = 'PENDING';
      refund.updatedAt = now;
      await this.momoRefunds.save(m, refund);
      await this.journal.record(m, 'momo.refund.requested', payment.id, {
        orderId: payment.orderId,
        refundOrderId: refund.refundOrderId,
        requestId: refund.requestId,
        amount: refund.amount,
      }, actor);
      return { refund, payment, collection, transId, fresh: true };
    });

    if (!prepared.fresh) return this.toMomoRefundResponse(prepared.refund, prepared.payment.status);

    let result: Record<string, unknown>;
    try {
      result = await this.momo.refund({
        orderId: prepared.refund.refundOrderId,
        requestId: prepared.refund.requestId,
        amount: prepared.refund.amount,
        transId: prepared.transId,
        description: prepared.refund.description,
      });
    } catch (error) {
      await this.setMomoRefundResult(prepared.refund.id, 'UNKNOWN', null, null, actor);
      this.logger.error(`MoMo refund result unresolved for order ${dto.orderId}; refundOrderId=${prepared.refund.refundOrderId}.`);
      throw new BadGatewayException('Chưa xác định được kết quả hoàn tiền MoMo. Hãy gửi lại cùng orderId, refundAmount và description để truy vấn lại an toàn.');
    }

    const resultCode = result.resultCode;
    const message = typeof result.message === 'string' ? result.message.slice(0, 500) : 'MoMo không trả mô tả kết quả.';
    const responseTransId = typeof result.transId === 'number' && Number.isSafeInteger(result.transId) && result.transId > 0
      ? result.transId
      : typeof result.transId === 'string' && /^\d+$/.test(result.transId) && Number.isSafeInteger(Number(result.transId)) && Number(result.transId) > 0
        ? Number(result.transId)
        : null;
    const responseMatches = result.orderId === prepared.refund.refundOrderId &&
      result.requestId === prepared.refund.requestId && result.amount === prepared.refund.amount;
    if (!Number.isInteger(resultCode) || !responseMatches || (resultCode === 0 && responseTransId === null)) {
      await this.setMomoRefundResult(prepared.refund.id, 'UNKNOWN', Number.isInteger(resultCode) ? resultCode as number : null, message, actor);
      this.logger.error(`MoMo refund response invalid for order ${dto.orderId}; resultCode=${String(resultCode)}; message=${message}`);
      throw new BadGatewayException('MoMo trả về kết quả hoàn tiền không hợp lệ; lệnh được giữ để đối soát, không tạo lệnh hoàn mới.');
    }

    if (resultCode !== 0) {
      this.logger.error(`MoMo refund rejected for order ${dto.orderId}; resultCode=${resultCode}; message=${message}`);
      await this.setMomoRefundResult(prepared.refund.id, 'FAILED', resultCode as number, message, actor);
      throw new UnprocessableEntityException(`MoMo từ chối hoàn tiền (resultCode ${resultCode}): ${message}`);
    }

    const completed = await this.db.write(async m => {
      const refund = (await this.momoRefunds.find(m, prepared.refund.id))!;
      refund.status = 'SUCCEEDED';
      refund.resultCode = resultCode as number;
      refund.message = message;
      refund.refundTransId = String(responseTransId);
      refund.updatedAt = new Date().toISOString();
      await this.momoRefunds.save(m, refund);
      const payment = (await this.paymentRepo.find(m, refund.paymentId))!;
      const totalRefunded = (await this.momoRefunds.listByPayment(m, payment.id))
        .filter(item => item.status === 'SUCCEEDED')
        .reduce((total, item) => total + item.amount, 0);
      if (totalRefunded >= prepared.collection.amount) payment.status = 'REFUNDED';
      await this.paymentRepo.save(m, payment);
      await this.journal.record(m, 'momo.refund.succeeded', payment.id, {
        orderId: payment.orderId,
        refundOrderId: refund.refundOrderId,
        requestId: refund.requestId,
        refundTransId: refund.refundTransId,
        amount: refund.amount,
        resultCode,
        message,
      }, actor);
      return { refund, payment };
    });
    return this.toMomoRefundResponse(completed.refund, completed.payment.status);
  }

  private async setMomoRefundResult(id: string, status: MomoRefund['status'], resultCode: number | null, message: string | null, actor: Actor) {
    await this.db.write(async m => {
      const refund = await this.momoRefunds.find(m, id);
      if (!refund) return;
      refund.status = status;
      refund.resultCode = resultCode;
      refund.message = message;
      refund.updatedAt = new Date().toISOString();
      await this.momoRefunds.save(m, refund);
      await this.journal.record(m, `momo.refund.${status.toLowerCase()}`, refund.paymentId, {
        refundId: refund.id,
        refundOrderId: refund.refundOrderId,
        resultCode,
        message,
      }, actor);
    });
  }

  private toMomoRefundResponse(refund: MomoRefund, paymentStatus: string) {
    return {
      orderId: refund.orderId,
      refundOrderId: refund.refundOrderId,
      requestId: refund.requestId,
      refundAmount: refund.amount,
      status: refund.status,
      resultCode: refund.resultCode ?? null,
      message: refund.message ?? null,
      refundTransId: refund.refundTransId ? Number(refund.refundTransId) : null,
      paymentStatus,
    };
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
