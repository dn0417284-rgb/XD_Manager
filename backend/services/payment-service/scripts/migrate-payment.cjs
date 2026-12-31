const path = require("node:path");
const { existsSync } = require("node:fs");

const serviceRoot = path.resolve(__dirname, "..");
const root = path.resolve(serviceRoot, "../../..");
const envPath = path.join(serviceRoot, ".env");
if (existsSync(envPath)) process.loadEnvFile(envPath);

async function main() {
  if (process.env.PAYMENT_DB_DRIVER === "sqljs") {
    throw new Error(
      "This command requires MySQL. Remove PAYMENT_DB_DRIVER=sqljs.",
    );
  }
  const { createPaymentDataSource } = require(
    path.join(
      root,
      "dist/backend/services/payment-service/src/database/data-source.js",
    ),
  );
  const source = createPaymentDataSource();
  try {
    await source.initialize();
    if (process.argv.includes("--check")) {
      const [row] = await source.query("SELECT DATABASE() AS db");
      console.log(`MySQL connected: ${row.db}`);
      if (await source.showMigrations())
        throw new Error("Pending migration. Run npm run migrate:payment.");
      const [lock] = await source.query(
        "SELECT id FROM payment_write_lock WHERE id=1",
      );
      if (!lock) throw new Error("Missing payment write lock row.");
      console.log("Payment migrations and write lock are ready.");
    } else {
      const applied = await source.runMigrations({ transaction: "each" });
      console.log(
        `Payment migration completed: ${applied.length} migration(s) applied.`,
      );
    }
  } catch (error) {
    const code = typeof error.code === "string" ? error.code : undefined;
    if (code)
      console.error(
        `MySQL operation failed (${code}). Check connection settings, schema and privileges in the Payment .env.`,
      );
    else
      console.error(
        "Payment database operation failed. Check configuration and migrations.",
      );
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

main().catch(() => {
  console.error(
    "Cannot configure Payment database. Check .env and run npm run build:payment.",
  );
  process.exitCode = 1;
});
