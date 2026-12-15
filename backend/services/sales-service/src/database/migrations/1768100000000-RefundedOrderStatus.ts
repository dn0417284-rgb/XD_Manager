import { MigrationInterface, QueryRunner } from 'typeorm';

export class RefundedOrderStatus1768100000000 implements MigrationInterface {
  name = 'RefundedOrderStatus1768100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("ALTER TABLE `orders` MODIFY `status` ENUM('PREPARING','SHIPPING','COMPLETED','CANCELLED','CANCELLATION_REQUESTED','REFUNDED') NOT NULL DEFAULT 'PREPARING'");
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("UPDATE `orders` SET `status`='CANCELLED' WHERE `status` IN ('REFUNDED','CANCELLATION_REQUESTED')");
    await queryRunner.query("ALTER TABLE `orders` MODIFY `status` ENUM('PREPARING','SHIPPING','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PREPARING'");
  }
}
