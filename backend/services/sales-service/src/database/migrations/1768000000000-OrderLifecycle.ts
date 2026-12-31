import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrderLifecycle1768000000000 implements MigrationInterface {
  name = 'OrderLifecycle1768000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const [name, type] of [['delivery_recipient', 'VARCHAR(120) NULL'], ['delivery_phone', 'VARCHAR(32) NULL'], ['delivery_address_text', 'TEXT NULL']] as const) {
      if (!(await queryRunner.hasColumn('orders', name))) {
        await queryRunner.query(`ALTER TABLE \`orders\` ADD \`${name}\` ${type}`);
      }
    }

    await queryRunner.query(`ALTER TABLE \`orders\` MODIFY \`status\` ENUM('received','confirmed','processing','shipping','completed','cancelled','PREPARING','SHIPPING','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PREPARING'`);
    await queryRunner.query(`UPDATE \`orders\` SET \`status\` = CASE
      WHEN \`status\` IN ('received','confirmed','processing') THEN 'PREPARING'
      WHEN \`status\` = 'shipping' THEN 'SHIPPING'
      WHEN \`status\` = 'completed' THEN 'COMPLETED'
      WHEN \`status\` = 'cancelled' THEN 'CANCELLED'
      ELSE \`status\` END`);
    await queryRunner.query(`ALTER TABLE \`orders\` MODIFY \`status\` ENUM('PREPARING','SHIPPING','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PREPARING'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`orders\` MODIFY \`status\` ENUM('PREPARING','SHIPPING','COMPLETED','CANCELLED','received','confirmed','processing','shipping','completed','cancelled') NOT NULL DEFAULT 'received'`);
    await queryRunner.query(`UPDATE \`orders\` SET \`status\` = CASE
      WHEN \`status\` = 'PREPARING' THEN 'processing'
      WHEN \`status\` = 'SHIPPING' THEN 'shipping'
      WHEN \`status\` = 'COMPLETED' THEN 'completed'
      WHEN \`status\` = 'CANCELLED' THEN 'cancelled'
      ELSE \`status\` END`);
    await queryRunner.query(`ALTER TABLE \`orders\` MODIFY \`status\` ENUM('received','confirmed','processing','shipping','completed','cancelled') NOT NULL DEFAULT 'received'`);
    for (const name of ['delivery_recipient', 'delivery_phone', 'delivery_address_text']) {
      if (await queryRunner.hasColumn('orders', name)) await queryRunner.query(`ALTER TABLE \`orders\` DROP COLUMN \`${name}\``);
    }
  }
}
