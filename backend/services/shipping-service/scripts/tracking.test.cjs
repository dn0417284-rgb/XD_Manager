require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { NestFactory } = require("@nestjs/core");
const {
  AppModule,
} = require("../../../../dist/backend/services/shipping-service/src/app.module.js");
const {
  GhnAdapter,
} = require("../../../../dist/backend/services/shipping-service/src/integrations/ghn/ghn.adapter.js");

test("Shipping tracking HTTP and GHN contract", async (t) => {
  const originalFetch = global.fetch;
  const env = { ...process.env };
  process.env.GHN_TOKEN = "test-provider-secret";
  process.env.GHN_SHOP_ID = "123";
  process.env.GHN_ENVIRONMENT = "staging";
  process.env.SHIPPING_API_TOKEN = "test-management-token";
  let calls = 0;
  let reply = () =>
    Response.json({
      code: 200,
      data: {
        order_code: "ABC123",
        status: "delivering",
        to_phone: "private",
        leadtime: "2026-11-28T00:00:00Z",
      },
    });
  global.fetch = async (url, options) => {
    if (new URL(url).hostname === "127.0.0.1")
      return originalFetch(url, options);
    calls++;
    assert.equal(new URL(url).hostname, "dev-online-gateway.ghn.vn");
    assert.equal(new URL(url).searchParams.get("order_code"), "ABC123");
    assert.equal(options.headers.Token, "test-provider-secret");
    assert.equal(options.headers.ShopId, "123");
    return reply();
  };
  const app = await NestFactory.create(AppModule, { logger: false });
  t.after(async () => {
    await app.close();
    global.fetch = originalFetch;
    process.env = env;
  });
  await app.listen(0, "127.0.0.1");
  const url = `${await app.getUrl()}/shipments/tracking/ABC123`;
  const get = () =>
    fetch(url, { headers: { Authorization: "Bearer test-management-token" } });
  await t.test(
    "rejects unauthenticated request before contacting GHN",
    async () => {
      assert.equal((await fetch(url)).status, 401);
      assert.equal(calls, 0);
    },
  );
  await t.test(
    "returns tracking fields without leaking recipient data",
    async () => {
      const response = await get();
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.status, "delivering");
      assert.equal(data.trackingCode, "ABC123");
      assert.equal("to_phone" in data, false);
    },
  );
  await t.test("rejects malformed code without provider request", async () => {
    const before = calls;
    await assert.rejects(
      new GhnAdapter().track("../bad"),
      (e) => e.getStatus() === 400,
    );
    assert.equal(calls, before);
  });
  await t.test("reports missing configuration", async () => {
    delete process.env.GHN_TOKEN;
    assert.equal((await get()).status, 503);
    process.env.GHN_TOKEN = "test-provider-secret";
  });
  await t.test("maps unknown tracking number", async () => {
    reply = () =>
      Response.json(
        { code: 400, message: "Đơn hàng không tồn tại" },
        { status: 400 },
      );
    assert.equal((await get()).status, 404);
  });
  await t.test("rejects mismatched provider result", async () => {
    reply = () =>
      Response.json({
        code: 200,
        data: { order_code: "OTHER", status: "delivered" },
      });
    assert.equal((await get()).status, 502);
  });
  await t.test("handles provider timeout", async () => {
    reply = () => {
      throw new DOMException("timeout", "TimeoutError");
    };
    assert.equal((await get()).status, 504);
  });
});
