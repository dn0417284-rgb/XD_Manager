import "reflect-metadata";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException, ConflictException } from "@nestjs/common";
import { createPaymentDataSource } from "../../database/data-source";
import { PaymentDatabase } from "../../database/database.module";
import { PaymentJournal } from "../../database/payment-journal";
import { PaymentsRepository } from "./payments.repository";
import { AttemptsRepository } from "../attempts/attempts.repository";
import { AttemptsService } from "../attempts/attempts.service";
import { MomoAdapter } from "../../integrations/momo/momo.adapter";
import { RefundsRepository } from "../refunds/refunds.repository";
import { PaymentsService } from "./payments.service";
import { PaymentResponseDto } from "./dto/payment-response.dto";
import { PaymentEvent } from "../settlements/entities/payment-event.entity";
import { Audit } from "../settlements/entities/audit.entity";
import type { Actor } from "../../payment.types";

const internal: Actor = { id: "sales", role: "INTERNAL" };
const customer: Actor = { id: "customer-1", role: "CUSTOMER" };
const input = {
  orderId: "order-1",
  customerId: customer.id,
  amount: 500000,
  method: "MOMO" as const,
};

async function fixture(t: TestContext) {
  process.env.NODE_ENV = "test";
  process.env.PAYMENT_DB_DRIVER = "sqljs";
  delete process.env.PAYMENT_TEST_DB_PATH;
  const source = createPaymentDataSource();
  await source.initialize();
  await source.runMigrations();
  const db = new PaymentDatabase(source);
  t.after(() => db.onApplicationShutdown());
  const repo = new PaymentsRepository();
  const journal = new PaymentJournal();
  const service = new PaymentsService(
    db,
    repo,
    new AttemptsRepository(),
    new RefundsRepository(),
    journal,
  );
  return { source, db, repo, journal, service };
}

test("MoMo return requires a matching provider result and credits only once", async (t) => {
  const { db, repo, journal, service } = await fixture(t);
  const previous = process.env.MOMO_PARTNER_CODE;
  t.after(() => {
    if (previous === undefined) delete process.env.MOMO_PARTNER_CODE;
    else process.env.MOMO_PARTNER_CODE = previous;
  });
  process.env.MOMO_PARTNER_CODE = "TEST";
  const payUrl = "https://test-payment.momo.vn/checkout";
  const result: Record<string, unknown> = {
    partnerCode: "TEST", resultCode: 0, transId: 123,
  };
  const momo = {
    create: async () => ({ payUrl, simulated: false }),
    query: async (orderId: string) => ({ orderId, ...result }),
  } as unknown as MomoAdapter;
  const attempts = new AttemptsService(db, new AttemptsRepository(), repo, journal, momo);
  const payment = await service.create(input, internal);
  const attempt = await attempts.createForInternalOrder(input.orderId, { requestId: "request-1" });
  assert.equal(attempt.payUrl, payUrl);
  await assert.rejects(attempts.query(attempt.id, { ...customer, id: "other" }), ForbiddenException);
  await assert.rejects(attempts.query(attempt.id, customer), ConflictException);
  result.amount = input.amount + 1;
  await assert.rejects(attempts.query(attempt.id, customer), ConflictException);
  assert.equal((await service.detail(payment.id, customer)).status, "PENDING");
  result.amount = input.amount;
  await attempts.query(attempt.id, customer);
  await attempts.query(attempt.id, customer);
  const detail = await service.detail(payment.id, customer);
  assert.equal(detail.status, "PAID");
  assert.equal(detail.collections.length, 1);
});

test("PaymentsService: retry of the same order keeps one payment and one creation event", async (t) => {
  const { db, repo, service } = await fixture(t);
  const first = await service.create(input, internal);
  assert.equal((await service.create(input, internal)).id, first.id);
  assert.equal((await db.read((m) => repo.list(m))).length, 1);
  assert.equal(
    (await db.read((m) => m.findBy(PaymentEvent, { type: "payment.created" })))
      .length,
    1,
  );
  await assert.rejects(
    service.create({ ...input, amount: 600000 }, internal),
    ConflictException,
  );
});

test("PaymentsService: customer cannot read or list another customer payment", async (t) => {
  const { service } = await fixture(t);
  const p = await service.create(input, internal);
  const stranger: Actor = { id: "customer-2", role: "CUSTOMER" };
  await assert.rejects(service.detail(p.id, stranger), ForbiddenException);
  assert.deepEqual(await service.list(stranger), []);
  assert.equal((await service.list(customer)).length, 1);
});

test("PaymentsService: only pending MoMo payments expire and expiry event is emitted once", async (t) => {
  const { db, repo, service } = await fixture(t);
  const online = await service.create(input, internal);
  const cod = await service.create(
    { ...input, orderId: "cod-1", method: "COD" },
    internal,
  );
  await db.write(async (m) => {
    for (const p of [online, cod]) {
      p.expiresAt = "2020-01-01T00:00:00.000Z";
      await repo.save(m, p);
    }
  });
  await service.expire();
  await service.expire();
  assert.equal((await service.detail(online.id, customer)).status, "EXPIRED");
  assert.equal((await service.detail(cod.id, customer)).status, "PENDING");
  assert.equal(
    (await db.read((m) => m.findBy(PaymentEvent, { type: "payment.expired" })))
      .length,
    1,
  );
});

test("PaymentsService: paid payment cannot be cancelled without a refund", async (t) => {
  const { db, repo, service } = await fixture(t);
  const p = await service.create(input, internal);
  await db.write((m) => repo.save(m, { ...p, status: "PAID" }));
  await assert.rejects(
    service.close(p.id, { reason: "cancel" }, internal),
    ConflictException,
  );
  assert.equal((await service.detail(p.id, customer)).status, "PAID");
});

test("PaymentsService: journal failure rolls back payment, event and audit together", async (t) => {
  const { db, repo, journal, service } = await fixture(t);
  const record = journal.record.bind(journal);
  journal.record = async (...args: Parameters<PaymentJournal["record"]>) => {
    await record(...args);
    throw new Error("Injected journal failure");
  };
  await assert.rejects(
    service.create(input, internal),
    /Injected journal failure/,
  );
  assert.equal((await db.read((m) => repo.list(m))).length, 0);
  assert.equal((await db.read((m) => m.find(PaymentEvent))).length, 0);
  assert.equal((await db.read((m) => m.find(Audit))).length, 0);
});

test("PaymentResponseDto: only declared API fields are serialized", async (t) => {
  const { service } = await fixture(t);
  const p = await service.create(input, internal);
  const dto = PaymentResponseDto.from({
    ...p,
    internalSecret: "must-not-leak",
  } as typeof p);
  assert.equal(dto.id, p.id);
  assert.equal(dto.amount, p.amount);
  assert.equal("internalSecret" in dto, false);
  assert.equal(Object.keys(dto).length, 8);
});
