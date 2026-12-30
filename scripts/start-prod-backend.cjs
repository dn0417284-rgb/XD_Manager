const { spawn } = require('node:child_process');
const path = require('node:path');
const { ports, databaseUrl } = require('./cloud-config.cjs');

const gatewayPort = Number(process.env.PORT || 3000);
const internal = { ...ports, chatbot: 3011 };
if (!Number.isInteger(gatewayPort) || gatewayPort < 1 || gatewayPort > 65535 ||
    Object.values(internal).includes(gatewayPort)) throw new Error('Invalid or conflicting gateway PORT');

const env = { ...process.env, NODE_ENV: 'production', DB_SSL: 'true',
  DB_POOL_SIZE: process.env.DB_POOL_SIZE || '2', PAYMENT_DB_DRIVER: 'mysql' };
delete env.AIVEN_MYSQL_URI;
delete env.DATABASE_URL;
for (const [name, port] of Object.entries(internal)) {
  env[name.toUpperCase() + '_URL'] = 'http://127.0.0.1:' + port;
}

const children = new Set();
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
  setTimeout(() => {
    for (const child of children) child.kill('SIGKILL');
  }, 10000).unref();
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

function start(name, port) {
  const gateway = name === 'api-gateway';
  const folder = gateway ? name : 'services/' + name + '-service';
  const entry = path.resolve(__dirname, '../dist/backend', folder, 'src/main.js');
  const config = { ...env, HOST: gateway ? '0.0.0.0' : '127.0.0.1', PORT: String(port), SERVICE_NAME: name };
  if (ports[name]) config.DATABASE_URL = databaseUrl(name);
  const child = spawn(process.execPath, [entry], { env: config, stdio: 'inherit', windowsHide: true });
  children.add(child);
  child.once('error', error => {
    console.error(name, error.message);
    stop(1);
  });
  child.once('exit', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(name, 'exited unexpectedly', signal || code);
      stop(1);
    }
  });
}

for (const [name, port] of Object.entries(internal)) start(name, port);
start('api-gateway', gatewayPort);
