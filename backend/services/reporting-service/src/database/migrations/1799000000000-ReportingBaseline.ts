import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportingBaseline1799000000000 implements MigrationInterface {
  async up(runner: QueryRunner) {
    await runner.query(`CREATE TABLE IF NOT EXISTS sales_order_facts (
      order_id CHAR(36) PRIMARY KEY,
      created_at DATETIME(3) NOT NULL,
      total DECIMAL(20, 0) NOT NULL,
      CONSTRAINT chk_sales_order_facts_total CHECK (total >= 0)
    ) ENGINE=InnoDB`);
    await runner.query(`CREATE OR REPLACE SQL SECURITY INVOKER VIEW sales_report AS
      SELECT COUNT(*) AS order_count, COALESCE(SUM(total), 0) AS order_total
      FROM sales_order_facts`);
  }

  async down() {
    throw new Error('Reporting baseline is forward-only.');
  }
}
