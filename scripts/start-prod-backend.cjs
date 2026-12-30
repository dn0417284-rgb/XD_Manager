const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { ports, databaseUrl } = require('./cloud-config.cjs');

const gatewayPort = Number(process.env.PORT) || 10000;
const internal = { ...ports, chatbot: 3011 };
// Values pasted from a dotenv file into Render can retain literal quotes.
const momoKeys = ['MOMO_PARTNER_CODE', 'MOMO_ACCESS_KEY', 'MOMO_SECRET_KEY',
  'MOMO_IPN_URL', 'MOMO_REDIRECT_URL'];
for (const key of ['PAYMENT_PROVIDER', ...momoKeys]) {
  const value = process.env[key]?.trim().replace(/^(["'])(.*)\1$/, '$2').trim();
  if (value) process.env[key] = value;
  else delete process.env[key];
}
if (!process.env.PAYMENT_PROVIDER && momoKeys.every(key => process.env[key])) {
  process.env.PAYMENT_PROVIDER = 'momo-sandbox';
}
console.log('Payment provider:', process.env.PAYMENT_PROVIDER ?? 'mock');
// Catalog and Sales authenticate loopback calls within this single process.
if (!process.env.INTERNAL_SHARED_SECRET?.trim() || process.env.INTERNAL_SHARED_SECRET.startsWith('CHANGE_ME')) {
  process.env.INTERNAL_SHARED_SECRET = randomBytes(32).toString('base64url');
  console.warn('Using a per-process INTERNAL_SHARED_SECRET for loopback calls.');
}
// All assertion issuers and verifiers share this process and loopback network.
// Session JWTs still require their own persistent ACCESS_TOKEN_SECRET.
const assertionKey = process.env.GATEWAY_ASSERTION_SECRET;
if (!assertionKey || assertionKey.startsWith('CHANGE_ME') || Buffer.byteLength(assertionKey) < 32) {
  process.env.GATEWAY_ASSERTION_SECRET = randomBytes(32).toString('base64url');
  console.warn('GATEWAY_ASSERTION_SECRET missing or invalid. Using a per-process key for loopback assertions.');
}
if (!Number.isInteger(gatewayPort) || gatewayPort < 1 || gatewayPort > 65535 ||
    Object.values(internal).includes(gatewayPort)) throw new Error('Invalid or conflicting gateway PORT');

Object.assign(process.env, {
  NODE_ENV: 'production',
  DB_SSL: 'true',
  DB_POOL_SIZE: process.env.DB_POOL_SIZE || '2',
  PAYMENT_DB_DRIVER: 'mysql',
});
const databases = new Map(Object.keys(ports).map(name => [name, databaseUrl(name)]));
delete process.env.AIVEN_MYSQL_URI;
delete process.env.DATABASE_URL;
for (const [name, port] of Object.entries(internal)) {
  process.env[name.toUpperCase() + '_URL'] = 'http://127.0.0.1:' + port;
}

const apps = [];
let stopping = false;

async function stop(code) {
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(1), 10000).unref();
  for (const app of apps.reverse()) {
    try {
      await app.close();
    } catch (error) {
      console.error('Shutdown failed', error);
      code = 1;
    }
  }
  process.exit(code);
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

async function start() {
  for (const [name, port] of Object.entries(internal)) {
    // TypeORM reads configuration both at module import and during Nest initialization.
    process.env.SERVICE_NAME = name;
    if (databases.has(name)) process.env.DATABASE_URL = databases.get(name);
    try {
      const { bootstrap } = require(path.resolve(__dirname, '../dist/backend/services', name + '-service/src/main.js'));
      apps.push(await bootstrap({ port, host: '127.0.0.1' }));
    } finally {
      delete process.env.DATABASE_URL;
    }
    if (stopping) return;
  }

  process.env.SERVICE_NAME = 'api-gateway';
  const { bootstrap } = require('../dist/backend/api-gateway/src/main.js');
  apps.push(await bootstrap({ port: gatewayPort, host: '0.0.0.0' }));
  console.log('Backend ready, RSS:', (process.memoryUsage().rss / 1024 ** 2).toFixed(1), 'MiB');
}

start().catch(error => {
  console.error('Failed to start', process.env.SERVICE_NAME, error);
  return stop(1);
});
