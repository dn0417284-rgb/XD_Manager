const mysql = require('mysql2/promise');
const { ports, aivenUri, databaseUrl } = require('./cloud-config.cjs');
const { seedDemo } = require('./cloud-seed.cjs');

async function migrate(name) {
  process.env.DATABASE_URL = databaseUrl(name);
  const db = require(`../dist/backend/services/${name}-service/src/database/data-source.js`);
  const source = db.default ?? db.createPaymentDataSource();
  await source.initialize();
  try {
    if (!source.migrations.length) throw new Error('Missing migrations for ' + name);
    const applied = await source.runMigrations({ transaction: 'each' });
    console.log(`xd_${name}: applied ${applied.length} migrations`);
  } finally {
    await source.destroy();
  }
}

async function setup() {
  const uri = aivenUri();
  process.env.DB_SSL = 'true';
  process.env.PAYMENT_DB_DRIVER = 'mysql';
  const connection = await mysql.createConnection({
    host: uri.hostname, port: Number(uri.port || 3306),
    user: decodeURIComponent(uri.username), password: decodeURIComponent(uri.password),
    ssl: { rejectUnauthorized: false }, charset: 'utf8mb4',
  });
  try {
    for (const name of Object.keys(ports)) {
      await connection.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs', ['xd_' + name]);
    }
    for (const name of Object.keys(ports)) await migrate(name);
    if (process.env.CLOUD_SEED !== 'false') await seedDemo(connection);
  } finally {
    await connection.end();
  }
}

setup().catch(error => {
  console.error('Cloud setup failed:', error.code || error.message, error.sqlMessage || '');
  process.exitCode = 1;
});
