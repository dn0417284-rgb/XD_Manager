const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

function databaseUrl(envPath) {
  const contents = fs.readFileSync(envPath, 'utf8');
  const line = contents.split(/\r?\n/).find(value => /^\s*DATABASE_URL\s*=/.test(value));
  if (!line) throw new Error(`Thiếu DATABASE_URL trong ${envPath}`);
  return line.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '');
}

function mysqlOptions(connectionString) {
  const url = new URL(connectionString);
  if (url.protocol !== 'mysql:') throw new Error('DATABASE_URL phải dùng giao thức mysql://');
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    charset: 'utf8mb4',
  };
}

async function main() {
  const root = path.resolve(__dirname, '..');
  const sales = await mysql.createConnection(mysqlOptions(databaseUrl(path.join(root, 'backend/services/sales-service/.env'))));
  const shipping = await mysql.createConnection(mysqlOptions(databaseUrl(path.join(root, 'backend/services/shipping-service/.env'))));
  try {
    const [shipments] = await shipping.query('SELECT sales_order_id, status FROM shipments');
    let activeOrders = 0;
    let completedOrders = 0;
    let missingOrders = 0;
    let conflictingOrders = 0;
    for (const shipment of shipments) {
      const target = shipment.status === 'DELIVERED' ? 'COMPLETED' : 'SHIPPING';
      const [result] = await sales.execute(
        target === 'COMPLETED'
          ? 'UPDATE orders SET status = ? WHERE id = ? AND status IN (\'PREPARING\', \'SHIPPING\', \'COMPLETED\')'
          : 'UPDATE orders SET status = ? WHERE id = ? AND status IN (\'PREPARING\', \'SHIPPING\')',
        [target, shipment.sales_order_id],
      );
      if (target === 'COMPLETED') completedOrders += result.affectedRows;
      else activeOrders += result.affectedRows;
      if (result.affectedRows === 0) {
        const [orders] = await sales.execute('SELECT status FROM orders WHERE id = ?', [shipment.sales_order_id]);
        if (!orders.length) missingOrders += 1;
        else if (orders[0].status !== target && !(target === 'SHIPPING' && orders[0].status === 'COMPLETED')) conflictingOrders += 1;
      }
    }
    process.stdout.write(`Đã đồng bộ: ${activeOrders} đơn SHIPPING, ${completedOrders} đơn COMPLETED; ${missingOrders} vận đơn mồ côi, ${conflictingOrders} trạng thái mâu thuẫn.\n`);
    if (missingOrders || conflictingOrders) throw new Error('Cần đối soát các vận đơn mồ côi hoặc trạng thái mâu thuẫn trước khi đưa luồng vào sử dụng.');
  } finally {
    await Promise.all([sales.end(), shipping.end()]);
  }
}

main().catch(error => {
  process.stderr.write(`Không thể đối soát đơn/vận đơn: ${error.message}\n`);
  process.exitCode = 1;
});
