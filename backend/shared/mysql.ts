export function mysqlOptions(url = '') {
  const ssl = process.env.DB_SSL === 'true' || /ssl-mode=REQUIRED|aivencloud\.com/i.test(url);
  return {
    url,
    poolSize: Number(process.env.DB_POOL_SIZE || 10),
    ...(ssl && { ssl: { rejectUnauthorized: false } }),
  };
}
