const { spawn } = require('node:child_process');
const { resolve } = require('node:path');

const applications = [
  'services/identity-service', 'services/catalog-service', 'services/inventory-service',
  'services/sales-service', 'services/shipping-service', 'services/supply-service',
  'services/reporting-service', 'api-gateway',
];

const children = [];
let stopping = false;

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) child.kill();
}

for (const application of applications) {
  const entry = resolve(__dirname, '../dist/backend', application, 'src/main.js');
  const env = { ...process.env };
  delete env.PORT;
  const child = spawn(process.execPath, [entry], { stdio: 'inherit', env });
  children.push(child);
  child.on('error', error => {
    console.error(application, error.message);
    stop(1);
  });
  child.on('exit', code => stop(code || 1));
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
