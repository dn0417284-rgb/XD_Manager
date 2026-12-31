import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrderReturns1768300000000 implements MigrationInterface {
  name = 'OrderReturns1768300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const columns: [string, string][] = [
      ['delivered_at', 'DATETIME(3) NULL'],
      ['return_status', 'VARCHAR(24) NULL'],
      ['return_reason', 'VARCHAR(500) NULL'],
      ['return_refund_account', 'VARCHAR(300) NULL'],
      ['return_requested_at', 'DATETIME(3) NULL'],
      ['return_refund_reference', 'VARCHAR(100) NULL'],
    ];
    for (const [name, type] of columns) {
      if (!(await queryRunner.hasColumn('orders', name))) {
        await queryRunner.query(`ALTER TABLE \`orders\` ADD \`${name}\` ${type}`);
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of ['return_refund_reference', 'return_requested_at', 'return_refund_account', 'return_reason', 'return_status', 'delivered_at']) {
      if (await queryRunner.hasColumn('orders', name)) {
        await queryRunner.query(`ALTER TABLE \`orders\` DROP COLUMN \`${name}\``);
      }
    }
  }
}
