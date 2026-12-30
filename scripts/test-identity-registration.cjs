// Run after build:backend with node --env-file=backend/services/identity-service/.env scripts/test-identity-registration.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const db = require('../dist/backend/services/identity-service/src/database/data-source').default;
const { OtpService } = require('../dist/backend/services/identity-service/src/modules/otp/otp.service');
const { OtpCodeEntity } = require('../dist/backend/services/identity-service/src/modules/otp/otp-code.entity');
const { AuthService } = require('../dist/backend/services/identity-service/src/modules/users/auth.service');
const mailer = require('../dist/backend/services/identity-service/src/modules/otp/smtp-mailer');

test('Registration requires verified email and consumes the proof once', async t => {
  await db.initialize();
  t.after(() => db.destroy());
  const runner = db.createQueryRunner();
  await runner.startTransaction();
  try {
    const manager = runner.manager;
    const otp = new OtpService(manager.getRepository(OtpCodeEntity));
    const auth = new AuthService(null, null, manager, otp);
    const email = randomUUID() + '@example.test';
    const account = { email, displayName: 'OTP test', password: randomUUID() };
    let code;
    let fail = true;
    t.mock.method(mailer, 'smtpTransport', () => ({
      async sendMail(message) {
        if (fail) throw new Error('SMTP unavailable');
        assert.equal(message.to, email);
        code = message.text.match(/Mã OTP của bạn là: ([0-9]{6})/)[1];
        assert.ok(message.html.includes('>' + code + '</td>'));
        assert.ok(message.html.includes(email));
        assert.match(message.html, /5 phút và chỉ sử dụng một lần/);
      },
    }));
    await assert.rejects(otp.send(email, 'REGISTER'), { status: 503 });
    fail = false;
    const response = await otp.send(email, 'REGISTER');
    assert.equal(response.delivery, 'EMAIL');
    assert.equal('devOtp' in response, false);
    await assert.rejects(otp.send(email, 'REGISTER'), { status: 429 });
    await assert.rejects(auth.register({ ...account, otp: code }), { status: 400 });
    const wrong = code === '000000' ? '111111' : '000000';
    await assert.rejects(otp.verify(email, 'REGISTER', wrong), { status: 400 });
    const proof = await otp.verify(email, 'REGISTER', code);
    await assert.rejects(auth.register({ ...account, otp: wrong, proof }), { status: 400 });
    const result = await auth.register({ ...account, otp: code, proof });
    assert.equal(result.accessToken.split('.').length, 3);
    assert.equal(result.user.email, email);
    assert.equal(result.user.hasPassword, true);
    await assert.rejects(auth.register({ ...account, otp: code, proof }), { status: 400 });
    process.env.GOOGLE_CLIENT_ID ||= 'test';
    await assert.rejects(auth.loginWithGoogle({ email }), { status: 400 });
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
  }
});

test('Google first login, OTP, repeat login and password setup', async t => {
  const { UserEntity } = require('../dist/backend/services/identity-service/src/modules/users/user.entity');
  const { verifyAccessToken } = require('../dist/backend/services/identity-service/src/modules/users/auth-token');
  await db.initialize();
  t.after(() => db.destroy());
  const runner = db.createQueryRunner();
  await runner.startTransaction();
  try {
    const manager = runner.manager;
    const users = manager.getRepository(UserEntity);
    const otp = new OtpService(manager.getRepository(OtpCodeEntity));
    const auth = new AuthService(users, null, manager, otp);
    const email = randomUUID() + '@example.test';
    const input = { idToken: randomUUID() };
    let code;
    let sends = 0;
    const returning = { idToken: randomUUID() };
    t.mock.method(auth.google, 'verifyIdToken', async ({ idToken }) => {
      assert.ok([input.idToken, returning.idToken].includes(idToken));
      return { getPayload: () => ({ email, email_verified: true, sub: 'google-test', name: 'Test' }) };
    });
    t.mock.method(mailer, 'smtpTransport', () => ({
      async sendMail(message) {
        sends++;
        assert.match(message.html, /lần đăng nhập đầu tiên bằng Google/);
        assert.equal(message.to, email);
        code = message.text.match(/Mã OTP của bạn là: ([0-9]{6})/)[1];
        assert.ok(message.html.includes('>' + code + '</td>'));
        assert.ok(message.html.includes(email));
        assert.match(message.html, /5 phút và chỉ sử dụng một lần/);
      },
    }));
    assert.deepEqual(await auth.loginWithGoogle(input), { requiresOtp: true, email });
    await assert.rejects(auth.loginWithGoogle(input), { status: 429 });
    await assert.rejects(otp.verify(email, 'GOOGLE', code), { status: 400 });
    const wrong = code === '000000' ? '111111' : '000000';
    await assert.rejects(auth.loginWithGoogle({ ...input, otp: wrong }), { status: 400 });
    assert.equal(await users.existsBy({ email }), false);
    const first = await auth.loginWithGoogle({ ...input, otp: code });
    assert.equal(first.user.hasPassword, false);
    assert.equal(verifyAccessToken(first.accessToken).hasPassword, false);
    await assert.rejects(auth.loginWithGoogle({ ...input, otp: code }), { status: 400 });
    assert.equal(await users.countBy({ email }), 1);
    const second = await auth.loginWithGoogle(returning);
    assert.ok(verifyAccessToken(second.accessToken));
    assert.equal('requiresOtp' in second, false);
    assert.equal(sends, 1);
    assert.equal(second.user.id, first.user.id);
    const ctx = { userId: second.user.id, sessionId: verifyAccessToken(second.accessToken).sid };
    const password = randomUUID();
    const token = await auth.changePassword(ctx, undefined, password);
    assert.equal(verifyAccessToken(token).hasPassword, true);
    assert.equal((await auth.getCurrentUser(ctx)).hasPassword, true);
    await assert.rejects(auth.changePassword(ctx, undefined, randomUUID()), { status: 400 });
    await assert.rejects(auth.changePassword(ctx, 'incorrect', randomUUID()), { status: 400 });
    const next = randomUUID();
    await auth.changePassword(ctx, password, next);
    assert.equal((await auth.login({ email, password: next })).user.hasPassword, true);
  } finally {
    await runner.rollbackTransaction();
    await runner.release();
  }
});
