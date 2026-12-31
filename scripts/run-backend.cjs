const { spawn } = require('node:child_process');
const path = require('node:path');

const services = [
  ['identity', 'backend/services/identity-service/.env', 'dist/backend/services/identity-service/src/main.js'],
  ['catalog', 'backend/services/catalog-service/.env', 'dist/backend/services/catalog-service/src/main.js'],
  ['inventory', 'backend/services/inventory-service/.env', 'dist/backend/services/inventory-service/src/main.js'],
  ['sales', 'backend/services/sales-service/.env', 'dist/backend/services/sales-service/src/main.js'],
  ['shipping', 'backend/services/shipping-service/.env', 'dist/backend/services/shipping-service/src/main.js'],
  ['supply', 'backend/services/supply-service/.env', 'dist/backend/services/supply-service/src/main.js'],
  ['reporting', 'backend/services/reporting-service/.env', 'dist/backend/services/reporting-service/src/main.js'],
  ['customer', 'backend/services/customer-service/.env', 'dist/backend/services/customer-service/src/main.js'],
  ['payment', 'backend/services/payment-service/.env', 'dist/backend/services/payment-service/src/main.js'],
  ['notification', 'backend/services/notification-service/.env', 'dist/backend/services/notification-service/src/main.js'],
  ['chatbot', 'backend/services/chatbot-service/.env', 'dist/backend/services/chatbot-service/src/main.js'],
  ['api-gateway', 'backend/api-gateway/.env', 'dist/backend/api-gateway/src/main.js'],
];

const children = new Set();
let stopping = false;

function stopAll(signal = 'SIGTERM') {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill(signal);
}

process.on('SIGINT', () => stopAll('SIGINT'));
process.on('SIGTERM', () => stopAll('SIGTERM'));

for (const [name, envFile, entrypoint] of services) {
  const child = spawn(process.execPath, [
    `--env-file-if-exists=${path.resolve(envFile)}`,
    path.resolve(entrypoint),
  ], { stdio: 'inherit', windowsHide: true });
  children.add(child);
  child.on('error', (error) => {
    console.error(`[${name}] Could not start: ${error.message}`);
  });
  child.on('exit', (code, signal) => {
    children.delete(child);
    if (!stopping && (code !== 0 || signal)) {
      console.error(`[${name}] exited with code ${code ?? 'none'}${signal ? ` (${signal})` : ''}.`);
    }
    if (children.size === 0) process.exitCode = code ?? 1;
  });
}
