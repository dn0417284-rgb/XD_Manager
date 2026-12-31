const ports = {
  identity: 3001, catalog: 3002, inventory: 3003, sales: 3004, shipping: 3005,
  supply: 3006, reporting: 3007, customer: 3008, payment: 3009, notification: 3010,
};

function aivenUri() {
  const uri = URL.parse(process.env.AIVEN_MYSQL_URI || '');
  if (uri?.protocol !== 'mysql:' || !uri.hostname || !uri.username || !uri.password ||
      ['http', 'https'].includes(uri.hostname)) {
    throw new Error('AIVEN_MYSQL_URI must be a MySQL URI with credentials.');
  }
  return uri;
}

function databaseUrl(name) {
  const uri = aivenUri();
  uri.pathname = '/xd_' + name;
  return uri.href;
}

module.exports = { ports, aivenUri, databaseUrl };
