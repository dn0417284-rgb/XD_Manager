const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const gateway = '../dist/backend/api-gateway/src/';
const catalog = '../dist/backend/services/catalog-service/src/modules/reviews/';
const sales = '../dist/backend/services/sales-service/src/modules/orders/';
const { GatewayController } = require(gateway + 'routing/gateway.controller');
const { ChatSocketGateway } = require(gateway + 'routing/chat-socket.gateway');
const { GatewayAuthService } = require(gateway + 'auth/gateway-auth.service');
const { ReviewsController } = require(catalog + 'reviews.controller');
const { ReviewsService } = require(catalog + 'reviews.service');
const { InternalOrderEligibilityController } = require(sales + 'internal-order-eligibility.controller');
const { OrdersService } = require(sales + 'orders.service');

test('GET reviews/me verifies the customer and checks completed purchases over loopback', async t => {
  process.env.GATEWAY_ASSERTION_SECRET = randomBytes(32).toString('hex');
  process.env.INTERNAL_SHARED_SECRET = randomBytes(32).toString('hex');
  const auth = new GatewayAuthService();
  auth.authenticateBearer = async () => ({ userId: 'buyer', sessionId: 'session', roles: ['CUSTOMER'] });
  let existing = null;
  let purchased = false;
  let checks = 0;
  const reviews = new ReviewsService({
    async findOneBy(where) {
      assert.deepEqual(where, { productId: 'DA-12', userId: 'buyer' });
      return existing;
    },
  }, { exist: async () => true });
  const orders = {
    async canReviewProduct(userId, productId) {
      assert.equal(userId, 'buyer');
      assert.equal(productId, 'DA-12');
      checks++;
      return { eligible: purchased };
    },
  };
  class TestModule {}
  Module({
    controllers: [GatewayController, ReviewsController, InternalOrderEligibilityController],
    providers: [
      { provide: ChatSocketGateway, useValue: {} },
      { provide: GatewayAuthService, useValue: auth },
      { provide: ReviewsService, useValue: reviews },
      { provide: OrdersService, useValue: orders },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const origin = await app.getUrl();
  process.env.CATALOG_URL = process.env.SALES_URL = origin;
  const url = origin + '/api/products/DA-12/reviews/me';
  assert.equal((await fetch(url)).status, 401);
  const read = async () => {
    const response = await fetch(url, { headers: { authorization: 'Bearer test' } });
    assert.equal(response.status, 200);
    return response.json();
  };
  for (purchased of [false, true]) {
    assert.deepEqual(await read(), { review: null, canReview: purchased, eligible: purchased, reviewed: false });
  }
  existing = { id: 'r1', rating: 5, comment: 'Good', createdAt: new Date(), userId: 'buyer' };
  const result = await read();
  assert.equal(result.review.id, 'r1');
  assert.equal(result.review.userId, undefined);
  assert.equal(result.canReview, false);
  assert.equal(result.reviewed, true);
  assert.equal(checks, 2);
});
