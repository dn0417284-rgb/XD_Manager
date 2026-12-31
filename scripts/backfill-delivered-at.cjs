const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

function mysqlOptions(envPath) {
  const line = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find(value => /^\s*DATABASE_URL\s*=/.test(value));
  if (!line) throw new Error(`Missing DATABASE_URL in ${envPath}`);
  const value = line.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
  const url = new URL(value);
  if (url.protocol !== 'mysql:') throw new Error(`DATABASE_URL must use mysql:// in ${envPath}`);
  return { host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), database: decodeURIComponent(url.pathname.slice(1)), charset: 'utf8mb4' };
}

async function main() {
  const root = path.resolve(__dirname, '..');
  const sales = await mysql.createConnection(mysqlOptions(path.join(root, 'backend/services/sales-service/.env')));
  const shipping = await mysql.createConnection(mysqlOptions(path.join(root, 'backend/services/shipping-service/.env')));
  try {
    const [rows] = await shipping.query(`
      SELECT s.sales_order_id, MIN(h.created_at) AS delivered_at
      FROM shipments s
      JOIN shipment_status_history h ON h.shipment_id = s.id AND h.status = 'DELIVERED'
      GROUP BY s.sales_order_id
    `);
    let updated = 0;
    for (const row of rows) {
      const [result] = await sales.execute(
        "UPDATE orders SET delivered_at = ? WHERE id = ? AND status = 'COMPLETED' AND delivered_at IS NULL",
        [row.delivered_at, row.sales_order_id],
      );
      updated += result.affectedRows;
    }
    process.stdout.write(`Backfilled delivered_at for ${updated} completed orders.\n`);
  } finally {
    await Promise.all([sales.end(), shipping.end()]);
  }
}

main().catch(error => { process.stderr.write(`Backfill failed: ${error.message}\n`); process.exitCode = 1; });
