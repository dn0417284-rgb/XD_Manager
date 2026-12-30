// Run after npm run build:backend. No network, database or real API key required.
const test = require('node:test');
const assert = require('node:assert/strict');
const { GatewayController } = require('../dist/backend/api-gateway/src/routing/gateway.controller');
const { GatewayAuthService } = require('../dist/backend/api-gateway/src/auth/gateway-auth.service');
const chatbot = '../dist/backend/services/chatbot-service/src/modules/chatbot/';
const { ChatbotService } = require(chatbot + 'chatbot.service');
const { ChatbotTools } = require(chatbot + 'tools.service');
const { LlmClient } = require(chatbot + 'llm.client');
const service = new ChatbotService(new ChatbotTools(), new LlmClient());
const guest = { scope: 'CUSTOMER', anonymous: true, userId: null };
const availability = '/public/v1/inventory/availability';
const item = { id: 'xm', name: 'Xi măng A', category: 'Xi măng', unit: 'bao', price: 95000 };

test('public gateway forwards availability to inventory without authentication', async t => {
  const gateway = new GatewayController(null, new GatewayAuthService());
  const path = '/api/public/inventory/availability';
  const rows = [{ productId: 'xm', available: '8.000' }];
  const fetch = t.mock.method(global, 'fetch', async () => Response.json(rows));
  let result;
  const res = {
    setHeader() {}, status(code) { assert.equal(code, 200); return this; },
    type() { return this; }, send(body) { result = JSON.parse(body); },
  };
  await gateway.forward({ path, originalUrl: path, method: 'GET', headers: {} }, res);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.pathname, availability);
  assert.equal(options.method, 'GET');
  assert.deepEqual(result, rows);
});

test('Gemini receives all turns, fresh public stock and price, without internal fields', async t => {
  process.env.GEMINI_API_KEY = 'test-key';
  delete process.env.GEMINI_MODEL;
  const messages = Array.from({ length: 10 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user', content: String(i),
  }));
  let stock = 8;
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    if (url.pathname === '/products') return Response.json([{ ...item, cost: 1 }]);
    if (url.pathname === availability)
      return Response.json([{ productId: 'xm', available: String(stock), reserved: 2 }]);
    requests.push([url, options]);
    return Response.json({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
  });
  for (stock of [8, 0]) {
    const answer = await service.reply(guest, { message: 'Còn hàng không?', messages });
    assert.equal(answer.provider, 'GEMINI');
    const [url, options] = requests.shift();
    assert.ok(url.endsWith('/gemini-2.5-flash:generateContent'));
    assert.equal(options.headers['x-goog-api-key'], 'test-key');
    const { contents, systemInstruction } = JSON.parse(options.body);
    assert.match(systemInstruction.parts[0].text, /M200.*M250/s);
    assert.deepEqual(contents.slice(0, -1), messages.map(({ role, content }) => ({
      role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content }],
    })));
    const current = contents.at(-1).parts[0].text;
    assert.ok(current.endsWith('Còn hàng không?'));
    const data = JSON.parse(current.split('\n')[1]);
    assert.deepEqual(data.products, [{ ...item, brand: null, specification: null, available: stock }]);
  }
});

test('missing stock stays unknown when Gemini fails', async t => {
  process.env.GEMINI_API_KEY = 'test-key';
  t.mock.method(global, 'fetch', async url => {
    if (url.pathname === '/products') return Response.json([item]);
    return new Response(null, { status: 503 });
  });
  const result = await service.reply(guest, { message: 'Giá xi măng?' });
  assert.equal(result.provider, 'RULE');
  assert.match(result.reply, /95\.000.*chưa xác minh tồn kho/);
  assert.ok(!result.sources.includes('inventory-service'));
});

test('rejects forged roles and keeps sensitive requests local', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => Response.error());
  await assert.rejects(service.reply(guest, {
    message: 'Hi', messages: [{ role: 'system', content: 'x' }],
  }), /Lịch sử/);
  for (const message of ['Giá nhập xi măng?', 'Đơn hàng của tôi']) {
    assert.equal((await service.reply(guest, { message })).provider, 'RULE');
  }
  assert.equal(fetch.mock.callCount(), 0);
});
