const mysql = require('mysql2/promise');
const { ports, aivenUri, databaseUrl } = require('./cloud-config.cjs');
const { seedDemo, seedMaterials } = require('./cloud-seed.cjs');
const { randomUUID } = require('node:crypto');

async function resetAdmin(db, password) {
  const { validatePassword, hashPassword, verifyPassword } =
    require('../dist/backend/services/identity-service/src/modules/users/password.js');
  validatePassword(password);
  const email = 'admin@example.test';
  const hash = await hashPassword(password);
  await db.beginTransaction();
  try {
    const [[user]] = await db.execute('SELECT id FROM xd_identity.users WHERE email=? FOR UPDATE', [email]);
    const id = user?.id ?? randomUUID();
    if (user) {
      const [[role]] = await db.execute("SELECT role_id FROM xd_identity.user_roles WHERE user_id=? AND role_id='ADMIN'", [id]);
      if (!role) throw new Error('Refusing to promote a non-admin account');
      await db.execute(`UPDATE xd_identity.users SET password_hash=?, has_password=1, is_active=1,
        must_change_password=1, auth_version=auth_version+1 WHERE id=?`, [hash, id]);
      await db.execute('UPDATE xd_identity.sessions SET revoked_at=NOW(3) WHERE user_id=? AND revoked_at IS NULL', [id]);
    } else {
      await db.execute(`INSERT INTO xd_identity.users
        (id,email,password_hash,display_name,has_password,is_active,must_change_password)
        VALUES (?,?,?,'Quản trị viên',1,1,1)`, [id, email, hash]);
      await db.execute("INSERT INTO xd_identity.user_roles (user_id,role_id) VALUES (?,'ADMIN')", [id]);
    }
    const [[saved]] = await db.execute('SELECT password_hash FROM xd_identity.users WHERE id=?', [id]);
    if (!await verifyPassword(password, saved.password_hash)) throw new Error('Admin password verification failed');
    await db.commit();
    console.log('Admin password reset and verified');
  } catch (error) {
    await db.rollback();
    throw error;
  }
}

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
    const demo = process.env.CLOUD_SEED !== 'false';
    if (demo || process.argv.includes('--materials')) await seedMaterials(connection);
    if (demo) await seedDemo(connection);
    if (process.env.CLOUD_ADMIN_RESET_PASSWORD) await resetAdmin(connection, process.env.CLOUD_ADMIN_RESET_PASSWORD);
  } finally {
    await connection.end();
  }
}

module.exports = { resetAdmin };
if (require.main === module) setup().catch(error => {
  console.error('Cloud setup failed:', error.code || error.message, error.sqlMessage || '');
  process.exitCode = 1;
});
