import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PaymentDatabase } from "../../database/database.module";
import { PaymentJournal } from "../../database/payment-journal";
import { requireRole } from "../../payment.auth";
import type { Actor } from "../../payment.types";
import { PaymentsRepository } from "../payments/payments.repository";
import { accessiblePayment } from "../payments/payment-access";
import { Collection } from "../payments/entities/collection.entity";
import { AttemptsRepository } from "./attempts.repository";
import { PaymentAttempt } from "./entities/payment-attempt.entity";
import { CreateAttemptDto } from "./dto/create-attempt.dto";
import { SandboxResultDto } from "./dto/sandbox-result.dto";
import { SimulatePaymentDto } from "./dto/simulate-payment.dto";
import { MomoAdapter } from "../../integrations/momo/momo.adapter";

function isFallback(a: PaymentAttempt) {
  return a.payUrl?.startsWith("/momo-sandbox-gateway?") === true;
}

@Injectable()
export class AttemptsService {
  constructor(
    private readonly db: PaymentDatabase,
    private readonly repo: AttemptsRepository,
    private readonly paymentRepo: PaymentsRepository,
    private readonly journal: PaymentJournal,
    readonly momo: MomoAdapter,
  ) {}
  async createForOrder(orderId: string, dto: CreateAttemptDto, actor: Actor) {
    requireRole(actor, "CUSTOMER");
    const payment = await this.db.read(async (m) => {
      const p = await this.paymentRepo.byOrder(m, orderId);
      if (!p) throw new NotFoundException("Không tìm thấy thanh toán cho đơn.");
      await accessiblePayment(m, this.paymentRepo, p.id, actor);
      return p;
    });
    return this.create(payment.id, dto, actor);
  }
  async createForInternalOrder(orderId: string, dto: CreateAttemptDto) {
    const payment = await this.db.read(async (m) => {
      const p = await this.paymentRepo.byOrder(m, orderId);
      if (!p) throw new NotFoundException("Không tìm thấy thanh toán cho đơn.");
      return p;
    });
    return this.create(payment.id, dto, {
      id: "sales-service",
      role: "INTERNAL",
    });
  }
  async retryForInternalOrder(orderId: string, dto: CreateAttemptDto) {
    const payment = await this.db.read(async (m) => {
      const p = await this.paymentRepo.byOrder(m, orderId);
      if (!p) throw new NotFoundException("Không tìm thấy thanh toán cho đơn.");
      return p;
    });
    return this.create(payment.id, dto, {
      id: "sales-service",
      role: "INTERNAL",
    }, true);
  }
  async create(id: string, dto: CreateAttemptDto, actor: Actor, retryExpired = false) {
    requireRole(actor, "CUSTOMER", "INTERNAL");
    const prepared = await this.db.write(async (m) => {
      const p = await accessiblePayment(m, this.paymentRepo, id, actor);
      const old = await this.repo.byRequest(m, dto.requestId);
      if (old) {
        if (old.paymentId !== id)
          throw new ConflictException("requestId đã dùng cho thanh toán khác.");
        return { attempt: old, payment: p, fresh: false };
      }
      if (p.method !== "MOMO")
        throw new ConflictException(
          "Thanh toán không còn đủ điều kiện tạo lần thử.",
        );
      const existingAttempts = await this.repo.list(m, id);
      if (retryExpired && p.status === "EXPIRED") {
        if (existingAttempts.some((a) => a.status === "SUCCEEDED"))
          throw new ConflictException("Giao dịch đã nhận tiền và đang chờ đối soát.");
        p.status = "PENDING";
        p.expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
        await this.paymentRepo.save(m, p);
        await this.journal.record(m, "payment.retry.opened", id, { orderId: p.orderId, expiresAt: p.expiresAt }, actor);
      }
      if (p.status !== "PENDING" || Date.parse(p.expiresAt) <= Date.now())
        throw new ConflictException("Thanh toán không còn đủ điều kiện tạo lần thử.");
      if (existingAttempts.some((a) =>
          ["CREATING", "PENDING", "UNKNOWN"].includes(a.status),
        )
      )
        throw new ConflictException(
          "Còn lần thử chưa rõ kết quả; hãy truy vấn trước.",
        );
      const attempt: PaymentAttempt = {
        id: randomUUID(),
        paymentId: id,
        requestId: dto.requestId,
        status: "CREATING",
        createdAt: new Date().toISOString(),
      };
      await this.repo.save(m, attempt);
      await this.journal.record(
        m,
        "payment.attempt.created",
        id,
        { attemptId: attempt.id },
        actor,
      );
      return { attempt, payment: p, fresh: true };
    });
    if (!prepared.fresh) return {
      ...prepared.attempt,
      paymentUrl: prepared.attempt.payUrl ?? null,
      simulated: isFallback(prepared.attempt) || this.momo.mode === "mock",
    };
    try {
      const result = await this.momo.create(
        prepared.attempt.id,
        prepared.attempt.requestId,
        prepared.payment.amount,
        prepared.payment.orderId,
      );
      if (result.simulated && result.payUrl) {
        console.warn("MoMo sandbox fallback", { orderId: prepared.payment.orderId, attemptId: prepared.attempt.id, requestId: dto.requestId });
      }
      return await this.db.write(async (m) => {
        const a = (await this.repo.find(m, prepared.attempt.id))!;
        if (a.status === "CREATING") a.status = "PENDING";
        a.payUrl = result.payUrl;
        await this.repo.save(m, a);
        return {
          ...a,
          simulated: result.simulated,
          paymentUrl: result.payUrl ?? null,
        };
      });
    } catch (error) {
      console.error("Payment attempt creation failed", {
        orderId: prepared.payment.orderId, attemptId: prepared.attempt.id, requestId: dto.requestId,
        error: error instanceof Error ? error.message : "unknown",
      });
      await this.db.write(async (m) => {
        const a = (await this.repo.find(m, prepared.attempt.id))!;
        if (a.status === "CREATING") {
          a.status = "UNKNOWN";
          await this.repo.save(m, a);
        }
      });
      throw error;
    }
  }
  sandboxResult(id: string, dto: SandboxResultDto, actor: Actor) {
    requireRole(actor, "CUSTOMER");
    if (this.momo.mode !== "momo-sandbox" && this.momo.mode !== "mock") throw new ForbiddenException();
    return this.result(id, {
      orderId: id, salesOrderId: dto.orderId, requestId: dto.requestId,
      amount: dto.amount, resultCode: dto.resultCode, transId: `SANDBOX:${id}`,
    }, actor, "fallback");
  }
  private result(
    attemptId: string,
    data: Record<string, unknown>,
    actor: Actor,
    source: "callback" | "query" | "fallback" = "callback",
  ) {
    if (!Number.isInteger(data.resultCode))
      throw new BadRequestException("resultCode không hợp lệ.");
    return this.db.write(async (m) => {
      const a = await this.repo.find(m, attemptId);
      if (!a) throw new NotFoundException("Không tìm thấy lần thử.");
      const p = await accessiblePayment(
        m,
        this.paymentRepo,
        a.paymentId,
        actor,
      );
      const verifyRequest = source !== "query";
      if (isFallback(a) !== (source === "fallback")) {
        throw new ForbiddenException("Sai nguồn xác nhận giao dịch.");
      }
      if (source === "fallback") {
        if (p.method !== "MOMO" || data.salesOrderId !== p.orderId ||
            data.amount !== p.amount || data.requestId !== a.requestId) {
          throw new ConflictException("Thông tin phiên mô phỏng không khớp.");
        }
        if (a.status === "SUCCEEDED" && p.status === "PAID" && data.resultCode === 0) return a;
        if (a.status !== "PENDING" || p.status !== "PENDING" || Date.parse(p.expiresAt) <= Date.now())
          throw new ConflictException("Phiên mô phỏng không còn hiệu lực.");
        if (data.resultCode === 1006) {
          a.status = "FAILED";
          p.status = "EXPIRED";
          p.expiresAt = new Date().toISOString();
          await this.repo.save(m, a);
          await this.paymentRepo.save(m, p);
          await this.journal.record(m, "payment.expired", p.id, { orderId: p.orderId, reason: "sandbox-cancel" }, actor);
          return a;
        }
      }
      const returnedOrderId = data.orderId;
      const returnedRequestId = data.requestId;
      const returnedAmount =
        typeof data.amount === "number"
          ? data.amount
          : typeof data.amount === "string" && /^\d+$/.test(data.amount)
            ? Number(data.amount)
            : NaN;
      const isQueryNotFound =
        !verifyRequest &&
        returnedOrderId === a.id &&
        Number.isInteger(data.resultCode) &&
        [1003, 1004, 1005, 1006].includes(data.resultCode as number) &&
        data.amount === undefined;
      if (data.resultCode !== 0 && (a.status === "SUCCEEDED" || a.status === "FAILED")) return a;
      if (isQueryNotFound) {
        a.status = "FAILED";
        await this.repo.save(m, a);
        return a;
      }
      if (
        returnedOrderId !== a.id ||
        (verifyRequest && returnedRequestId !== a.requestId) ||
        ((data.resultCode === 0 || data.amount !== undefined) && returnedAmount !== p.amount)
      )
        throw new ConflictException(
          `Kết quả MoMo không khớp (orderId=${String(returnedOrderId)}, amount=${String(data.amount)}).`,
        );
      if (data.resultCode !== 0) {
        if (a.status !== "SUCCEEDED") {
          a.status = [1001, 1003, 1004, 1005, 1006].includes(
            data.resultCode as number,
          )
            ? "FAILED"
            : "UNKNOWN";
          await this.repo.save(m, a);
        }
        return a;
      }
      const rawId = data.transId;
      if (
        (typeof rawId !== "string" || !rawId.trim()) &&
        (typeof rawId !== "number" ||
          !Number.isSafeInteger(rawId) ||
          rawId <= 0)
      )
        throw new BadRequestException("transId không hợp lệ.");
      const transactionId = `MOMO:${rawId}`;
      const existing = await this.paymentRepo.byTransaction(m, transactionId);
      if (existing) {
        if (existing.attemptId !== a.id)
          throw new ConflictException("Mã giao dịch đã gắn lần thử khác.");
        return existing;
      }
      const disposition =
        p.status === "PAID"
          ? "DUPLICATE"
          : p.status !== "PENDING" || Date.parse(p.expiresAt) <= Date.now()
            ? "LATE"
            : "APPLIED";
      const c: Collection = {
        id: randomUUID(),
        paymentId: p.id,
        attemptId: a.id,
        transactionId,
        amount: p.amount,
        disposition,
        createdAt: new Date().toISOString(),
      };
      await this.paymentRepo.saveCollection(m, c);
      a.status = "SUCCEEDED";
      await this.repo.save(m, a);
      if (disposition === "APPLIED") p.status = "PAID";
      else if (p.status === "PENDING") p.status = "EXPIRED";
      await this.paymentRepo.save(m, p);
      await this.journal.record(
        m,
        disposition === "APPLIED" ? "payment.paid" : "payment.review_required",
        p.id,
        { orderId: p.orderId, collection: c },
        actor,
      );
      return c;
    });
  }
  ipn(input: unknown) {
    const data = this.momo.verify(input);
    if (typeof data.orderId !== "string")
      throw new BadRequestException("orderId không hợp lệ.");
    return this.result(data.orderId, data, { id: "momo", role: "INTERNAL" });
  }
  async query(id: string, actor: Actor) {
    const a = await this.db.read(async (m) => {
      const row = await this.repo.find(m, id);
      if (!row) throw new NotFoundException("Không tìm thấy lần thử.");
      await accessiblePayment(m, this.paymentRepo, row.paymentId, actor);
      return row;
    });
    if (isFallback(a)) {
      return this.db.write(async (m) => {
        const current = (await this.repo.find(m, id))!;
        const payment = await accessiblePayment(m, this.paymentRepo, current.paymentId, actor);
        if (current.status === "PENDING" && (payment.status !== "PENDING" || Date.parse(payment.expiresAt) <= Date.now())) {
          current.status = "FAILED";
          await this.repo.save(m, current);
        }
        return current;
      });
    }
    const data = await this.momo.query(a.id, randomUUID());
    if (data.partnerCode !== process.env.MOMO_PARTNER_CODE)
      throw new ConflictException("Sai partnerCode.");
    return this.result(a.id, data, actor, "query");
  }
  async simulate(id: string, dto: SimulatePaymentDto, actor: Actor) {
    requireRole(actor, "OWNER");
    if (this.momo.mode !== "mock")
      throw new ForbiddenException("Chỉ mô phỏng trong chế độ mock.");
    const prepared = await this.db.read(async (m) => {
      const a = await this.repo.find(m, id);
      if (!a) throw new NotFoundException("Không tìm thấy lần thử.");
      return {
        a,
        p: await accessiblePayment(m, this.paymentRepo, a.paymentId, actor),
      };
    });
    return this.result(
      id,
      {
        orderId: id,
        requestId: prepared.a.requestId,
        amount: prepared.p.amount,
        resultCode: dto.resultCode ?? 0,
        transId: dto.transactionId,
      },
      actor,
    );
  }
  candidates() {
    return this.db.read((m) => this.repo.due(m, Date.now()));
  }
  markQueried(id: string) {
    return this.db.write(async (m) => {
      const a = await this.repo.find(m, id);
      if (a && ["CREATING", "PENDING", "UNKNOWN"].includes(a.status) &&
          Date.parse(a.createdAt) + 15 * 60_000 > Date.now()) {
        const payment = await this.paymentRepo.find(m, a.paymentId);
        if (payment?.status !== "PENDING" || Date.parse(payment.expiresAt) <= Date.now()) return false;
        a.lastQueriedAt = new Date().toISOString();
        await this.repo.save(m, a);
        return true;
      }
      return false;
    });
  }
}
