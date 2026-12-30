// Run with node --test scripts/test-otp-delivery.cjs after build:backend.
const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');
const { OtpService } = require('../dist/backend/services/identity-service/src/modules/otp/otp.service');
const { HttpExceptionEnvelopeFilter } = require('../dist/backend/shared/http-exception.filter');
const { ServiceUnavailableException } = require('@nestjs/common');

function fixture(t) {
  t.mock.property(process, 'env', {
    SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_FROM: 'sender@example.test',
  });
  const codes = {
    existsBy: async () => false, update: async () => {}, create: row => row,
    save: async row => { codes.row = row; },
    delete: async ({ id }) => { assert.equal(id, codes.row.id); codes.row = null; },
  };
  return { codes, otp: new OtpService(codes) };
}

test('SMTP retries the same code via STARTTLS after a timeout', async t => {
  const { otp } = fixture(t);
  const attempts = [];
  t.mock.method(nodemailer, 'createTransport', options => ({
    async sendMail(message) {
      attempts.push({ options, message });
      if (options.port === 465) throw Object.assign(new Error(), { code: 'ETIMEDOUT' });
    },
  }));
  const result = await otp.send('user@example.test', 'LOGIN');
  assert.equal(result.delivery, 'EMAIL');
  assert.deepEqual(attempts.map(({ options: o }) => [o.port, o.secure]), [[465, true], [587, false]]);
  for (const { options: o } of attempts) {
    assert.deepEqual([o.connectionTimeout, o.greetingTimeout, o.socketTimeout, o.requireTLS], [8000, 8000, 10000, true]);
  }
  assert.deepEqual(attempts[0].message, attempts[1].message);
});

function envelope(error) {
  let result;
  const response = { setHeader() {}, status() { return this; }, json(value) { result = value; } };
  new HttpExceptionEnvelopeFilter().catch(error, { switchToHttp: () => ({
    getRequest: () => ({ headers: {} }), getResponse: () => response,
  }) });
  return result.error;
}

test('Google delivery failure removes the OTP and exposes only the public 503', async t => {
  const { otp, codes } = fixture(t);
  t.mock.method(nodemailer, 'createTransport', () => ({
    async sendMail() { throw new Error('private provider error'); },
  }));
  await assert.rejects(otp.send('user@example.test', 'GOOGLE', 'sub'), error => {
    assert.equal(error.getStatus(), 503);
    assert.match(envelope(error).message, /không gửi được mã OTP/);
    return true;
  });
  assert.equal(codes.row, null);
  assert.equal(envelope(new ServiceUnavailableException('private')).message, 'Đã xảy ra lỗi hệ thống.');
});

test('HTTPS takes precedence when a Resend key is configured', async t => {
  const { otp } = fixture(t);
  process.env.RESEND_API_KEY = 'test';
  const smtp = t.mock.method(nodemailer, 'createTransport', () => assert.fail());
  const http = t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(JSON.parse(options.body).to, 'user@example.test');
    return new Response('{}');
  });
  await otp.send('user@example.test', 'REGISTER');
  assert.equal(http.mock.callCount(), 1);
  assert.equal(smtp.mock.callCount(), 0);
});
