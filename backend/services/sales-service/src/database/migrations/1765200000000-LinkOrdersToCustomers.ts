import { MigrationInterface, QueryRunner } from 'typeorm';

export class LinkOrdersToCustomers1765200000000 implements MigrationInterface {
  name = 'LinkOrdersToCustomers1765200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('orders', 'user_id'))) {
      await queryRunner.query('ALTER TABLE `orders` ADD `user_id` CHAR(36) NULL');
      await queryRunner.query('CREATE INDEX `idx_orders_user_id` ON `orders` (`user_id`)');
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('orders', 'user_id')) {
      await queryRunner.query('DROP INDEX `idx_orders_user_id` ON `orders`');
      await queryRunner.query('ALTER TABLE `orders` DROP COLUMN `user_id`');
    }
  }
}
