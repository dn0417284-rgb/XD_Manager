import "reflect-metadata";
import { createHmac } from "node:crypto";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { ForbiddenException, ConflictException } from "@nestjs/common";
import { createPaymentDataSource } from "../../database/data-source";
import { PaymentDatabase } from "../../database/database.module";
import { PaymentJournal } from "../../database/payment-journal";
import { PaymentsRepository } from "./payments.repository";
import { AttemptsRepository } from "../attempts/attempts.repository";
import { AttemptsService } from "../attempts/attempts.service";
import { PaymentRelayService } from "../../integrations/momo/payment-relay.service";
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

function sandbox(t: TestContext, proxy = "") {
  const previous = process.env;
  process.env = {
    ...previous, MOMO_PROXY_URL: proxy, PAYMENT_PROVIDER: "momo-sandbox", MOMO_PARTNER_CODE: "TEST",
    MOMO_ACCESS_KEY: "test-access", MOMO_SECRET_KEY: "test-secret",
    MOMO_REDIRECT_URL: "https://store.example/payment-result",
    MOMO_IPN_URL: "https://api.example/api/webhooks/momo",
  };
  t.after(() => { process.env = previous; });
  return new MomoAdapter();
}

test("Signed tunnel registration probes Windows, preserves admin choice and rejects replay", async t => {
  const { db } = await fixture(t);
  sandbox(t);
  const secret = "test-only-signature-key";
  process.env.INTERNAL_SHARED_SECRET = secret;
  const relay = new PaymentRelayService(db);
  const sign = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  const registration = (proxyUrl: string, timestamp: number) => ({
    proxyUrl, timestamp, signature: sign(`momo-relay-register:${timestamp}:${proxyUrl}`),
  });
  let online = true;
  t.mock.method(globalThis, "fetch", async (address: string) => {
    if (!online) throw new Error("offline");
    const nonce = new URL(address).searchParams.get("nonce");
    return Response.json({ signature: sign(`momo-relay-health:${nonce}`) });
  });
  const now = Date.now();
  const first = registration("https://first.trycloudflare.com", now);
  const second = registration("https://second.trycloudflare.com", now + 1);
  await assert.rejects(relay.register({ ...first, signature: "0".repeat(64) }));
  await assert.rejects(relay.register(registration("https://example.com", now)));
  await assert.rejects(relay.register(registration(first.proxyUrl, now - 180000)));
  await relay.register(first);
  assert.deepEqual(await relay.status(), { active: false, ready: true, proxyUrl: first.proxyUrl });
  await relay.update({ active: true });
  await relay.register(second);
  await assert.rejects(relay.register(first));
  assert.deepEqual(await relay.status(), { active: true, ready: true, proxyUrl: second.proxyUrl });
  online = false;
  assert.equal((await relay.status()).ready, false);
  await relay.update({ active: false });
  await assert.rejects(relay.update({ active: true }));
  assert.deepEqual(await relay.current(), { active: false, proxyUrl: second.proxyUrl });
});

test("Payment Relay startup creates a missing table and repairs missing settings columns", async t => {
  const { source, db } = await fixture(t);
  await source.query("DROP TABLE payment_relay");
  const relay = new PaymentRelayService(db);
  await relay.onModuleInit();
  const initialRunner = source.createQueryRunner();
  let table: Awaited<ReturnType<typeof initialRunner.getTable>>;
  try { table = await initialRunner.getTable("payment_relay"); }
  finally { await initialRunner.release(); }
  assert.deepEqual(table?.columns.map(column => column.name).sort(), ["active", "id", "proxyUrl", "registeredAt"]);

  await source.query("DROP TABLE payment_relay");
  await source.query("CREATE TABLE payment_relay (id int PRIMARY KEY)");
  await relay.onModuleInit();
  const runner = source.createQueryRunner();
  try {
    table = await runner.getTable("payment_relay");
    assert.deepEqual(table?.columns.map(column => column.name).sort(), ["active", "id", "proxyUrl", "registeredAt"]);
    assert.deepEqual(await relay.current(), { active: false, proxyUrl: "" });
  } finally {
    await runner.release();
  }
});

test("Relay settings override the environment across reads and switch an existing adapter immediately", async t => {
  const { db } = await fixture(t);
  const initial = "https://initial.example/relay";
  sandbox(t, initial);
  const relay = new PaymentRelayService(db);
  const adapter = new MomoAdapter(relay);
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    requests.push(url);
    return Response.json({ resultCode: 0, payUrl: "https://test-payment.momo.vn/pay" });
  });
  const create = () => adapter.create("attempt", "request", input.amount, input.orderId);
  assert.deepEqual(await relay.current(), { active: true, proxyUrl: initial });
  await create();
  for (const proxyUrl of ["", "file:///invalid", "https://", "https://user:pass@example.com"]) {
    await assert.rejects(relay.save({ proxyUrl, active: true }));
  }
  const proxyUrl = "https://fresh.trycloudflare.com";
  await relay.save({ proxyUrl: " " + proxyUrl + " ", active: true });
  assert.deepEqual(await new PaymentRelayService(db).current(), { active: true, proxyUrl });
  await create();
  await adapter.query("attempt", "check");
  await relay.save({ proxyUrl: "", active: false });
  assert.match((await create()).payUrl!, /^\/momo-sandbox-gateway\?/);
  assert.deepEqual(await new PaymentRelayService(db).current(), { active: false, proxyUrl: "" });
  await adapter.query("attempt", "check");
  assert.deepEqual(requests, [initial, proxyUrl, proxyUrl, "https://test-payment.momo.vn/v2/gateway/api/query"]);
});

test("MoMo supports HTTP(S) proxies on any host and ignores malformed or unsupported URLs", async t => {
  sandbox(t);
  const warnings = t.mock.method(console, "warn", () => {});
  const errors = t.mock.method(console, "error", () => {});
  const destinations: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    destinations.push(url);
    throw new TypeError("offline");
  });
  const direct = "https://test-payment.momo.vn/v2/gateway/api/query";
  for (const proxy of ["https://demo.trycloudflare.com", "https://demo.ngrok-free.dev/pay?mode=test", "http://127.0.0.1:8080/relay"]) {
    process.env.MOMO_PROXY_URL = proxy;
    await assert.rejects(new MomoAdapter().query("attempt", "request"));
    assert.equal(destinations.at(-1), proxy);
    assert.equal(errors.mock.calls.at(-1)?.arguments[1].via, "proxy");
  }
  for (const invalid of ["ftp://example.com", "https://", "http://bad host", "https:example.com"]) {
    process.env.MOMO_PROXY_URL = invalid;
    await assert.rejects(new MomoAdapter().query("attempt", "request"));
    assert.equal(destinations.at(-1), direct);
    assert.equal(errors.mock.calls.at(-1)?.arguments[1].via, "direct");
  }
  assert.equal(warnings.mock.callCount(), 4);
});

test("Apps Script relays signed create/query, keeps refunds direct and falls back only on create", async t => {
  const proxy = "https://script.google.com/macros/s/test-deployment/exec";
  const momo = sandbox(t, proxy);
  const base = "https://test-payment.momo.vn/v2/gateway/api/";
  const payUrl = "https://test-payment.momo.vn/pay";
  const calls: { url: string; options: RequestInit; json: { url: string; payload: { orderId: string; accessKey?: string; signature: string } } }[] = [];
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    calls.push({ url, options, json: JSON.parse(String(options.body)) });
    if (calls.length > 3) throw new TypeError("offline");
    return Response.json({ resultCode: 0, payUrl, message: "OK", orderId: "attempt" });
  });
  const create = () => momo.create("attempt", "request", 500000, "order");
  assert.deepEqual(await create(), { simulated: false, payUrl });
  assert.equal((await momo.query("attempt", "check")).message, "OK");
  for (const [i, path] of ["create", "query"].entries()) {
    const { url, options, json } = calls[i];
    assert.equal(url, proxy);
    assert.equal(options.redirect, "follow");
    assert.equal(options.method, "POST");
    assert.deepEqual(options.headers, { "Content-Type": "application/json" });
    assert.equal(json.url, base + path);
    assert.equal(json.payload.orderId, "attempt");
    assert.equal(json.payload.accessKey, undefined);
    assert.match(json.payload.signature, /^[a-f0-9]{64}$/);
  }
  await momo.refund({ orderId: "refund", requestId: "r", transId: 1, amount: 500000, description: "test" });
  assert.equal(calls[2].url, base + "refund");
  assert.equal(calls[2].options.redirect, "error");
  assert.match((await create()).payUrl!, /^\/momo-sandbox-gateway\?/);
  await assert.rejects(momo.query("attempt", "offline"));
  assert.equal(calls.length, 5);
});

test("Worker closes stale attempts including previously expired payments and leaves new retries eligible", async t => {
  const { db, repo, service, journal } = await fixture(t);
  const rows = new AttemptsRepository();
  const momo = sandbox(t);
  const attempts = new AttemptsService(db, rows, repo, journal, momo);
  const old = new Date(Date.now() - 16 * 60_000).toISOString();
  const recent = new Date(Date.now() - 2 * 60_000).toISOString();
  const payment = await service.create(input, internal);
  const legacy = await service.create({ ...input, orderId: "legacy" }, internal);
  const live = await service.create({ ...input, orderId: "live" }, internal);
  await db.write(async m => {
    await repo.save(m, { ...payment, expiresAt: old });
    await repo.save(m, { ...legacy, status: "EXPIRED", expiresAt: old });
    for (const status of ["CREATING", "UNKNOWN", "PENDING"] as const) {
      await rows.save(m, { paymentId: payment.id, id: status, requestId: status, createdAt: old, status });
    }
    await rows.save(m, { paymentId: legacy.id, id: "legacy", requestId: "legacy", createdAt: old, status: "UNKNOWN" });
    await rows.save(m, { paymentId: live.id, id: "live", requestId: "live", createdAt: recent, status: "PENDING" });
    await rows.save(m, { paymentId: live.id, id: "paid", requestId: "paid", createdAt: old, status: "SUCCEEDED" });
  });
  await service.expire();
  await service.expire();
  const detail = await service.detail(payment.id, customer);
  assert.equal(detail.status, "EXPIRED");
  assert.ok(detail.attempts.every(a => a.status === "FAILED"));
  assert.equal((await service.detail(legacy.id, customer)).attempts[0].status, "FAILED");
  assert.equal((await db.read(m => rows.find(m, "paid")))?.status, "SUCCEEDED");
  assert.deepEqual((await attempts.candidates()).map(a => a.id), ["live"]);
  assert.equal(await attempts.markQueried("legacy"), false);
  assert.equal(await attempts.markQueried("live"), true);
  assert.deepEqual(await attempts.candidates(), []);
  t.mock.method(globalThis, "fetch", async () => Response.json({ resultCode: 0, payUrl: "https://test-payment.momo.vn/pay" }));
  const retry = await attempts.retryForInternalOrder(input.orderId, { requestId: "retry" });
  await service.expire();
  assert.equal((await db.read(m => rows.find(m, retry.id)))?.status, "PENDING");
});

test("MoMo credit card payload and fallback on network, timeout, IP block or maintenance", async t => {
  const momo = sandbox(t);
  const errors = t.mock.method(console, "error", () => {});
  let response = async () => Response.json({ resultCode: 0, payUrl: "https://test-payment.momo.vn/pay" });
  let sent: Record<string, unknown> = {};
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    sent = JSON.parse(String(options.body));
    return response();
  });
  const create = () => momo.create("attempt", "req&1", 500000, "order-1");
  assert.equal((await create()).simulated, false);
  assert.deepEqual(sent, {
    amount: 500000, extraData: "", lang: "vi", partnerCode: "TEST", orderId: "attempt",
    orderInfo: "Thanh toan attempt", requestId: "req&1", requestType: "payWithCC",
    ipnUrl: process.env.MOMO_IPN_URL, redirectUrl: process.env.MOMO_REDIRECT_URL + "?salesOrderId=order-1",
    autoCapture: true, signature: sent.signature,
  });
  assert.match(String(sent.signature), /^[a-f0-9]{64}$/);
  for (response of [
    async () => { throw new TypeError("fetch failed"); },
    async () => { throw new DOMException("timeout", "TimeoutError"); },
    async () => new Response("Forbidden", { status: 403 }),
    async () => new Response("Maintenance", { status: 503 }),
    async () => Response.json({ resultCode: 10, message: "Bảo trì" }),
  ]) {
    assert.deepEqual(await create(), {
      simulated: true, payUrl: "/momo-sandbox-gateway?orderId=order-1&amount=500000&requestId=req%261",
    });
  }
  response = async () => Response.json({ resultCode: 13, message: "Invalid signature" }, { status: 400 });
  await assert.rejects(create());
  assert.equal(errors.mock.callCount(), 6);
  assert.match(JSON.stringify(errors.mock.calls.at(-1)?.arguments), /Invalid signature/);
});

test("Only the customer can settle a matching pending fallback once, including after cancellation and retry", async t => {
  const { db, repo, journal, service } = await fixture(t);
  const momo = sandbox(t);
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 403 }));
  const attempts = new AttemptsService(db, new AttemptsRepository(), repo, journal, momo);
  const payment = await service.create(input, internal);
  const dto = { orderId: input.orderId, amount: input.amount, requestId: "r1", resultCode: 0 as const };
  const first = await attempts.createForInternalOrder(input.orderId, dto);
  assert.equal((await attempts.createForInternalOrder(input.orderId, dto)).paymentUrl, first.payUrl);
  await assert.rejects(attempts.sandboxResult(first.id, dto, { ...customer, id: "other" }), ForbiddenException);
  await assert.rejects(attempts.sandboxResult(first.id, { ...dto, amount: 1 }, customer), ConflictException);
  await assert.rejects(attempts.sandboxResult(first.id, { ...dto, requestId: "other" }, customer), ConflictException);
  await attempts.sandboxResult(first.id, { ...dto, resultCode: 1006 }, customer);
  assert.equal((await service.detail(payment.id, customer)).status, "EXPIRED");
  await assert.rejects(attempts.sandboxResult(first.id, dto, customer), ConflictException);
  const retry = { ...dto, requestId: "r2" };
  const second = await attempts.retryForInternalOrder(input.orderId, retry);
  await Promise.all([1, 2].map(() => attempts.sandboxResult(second.id, retry, customer)));
  const detail = await service.detail(payment.id, customer);
  assert.equal(detail.status, "PAID");
  assert.equal(detail.collections.length, 1);
  assert.equal(detail.collections[0].transactionId, "MOMO:SANDBOX:" + second.id);
});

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
    mode: "momo-sandbox",
    create: async () => ({ payUrl, simulated: false }),
    query: async (orderId: string) => ({ orderId, ...result }),
  } as unknown as MomoAdapter;
  const attempts = new AttemptsService(db, new AttemptsRepository(), repo, journal, momo);
  const payment = await service.create(input, internal);
  const attempt = await attempts.createForInternalOrder(input.orderId, { requestId: "request-1" });
  assert.equal(attempt.payUrl, payUrl);
  await assert.rejects(attempts.sandboxResult(attempt.id, {
    orderId: input.orderId, amount: input.amount, requestId: "request-1", resultCode: 0,
  }, customer), ForbiddenException);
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
