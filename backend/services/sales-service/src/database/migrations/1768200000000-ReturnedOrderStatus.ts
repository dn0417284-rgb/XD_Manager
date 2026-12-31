import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReturnedOrderStatus1768200000000 implements MigrationInterface {
  name = 'ReturnedOrderStatus1768200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("ALTER TABLE `orders` MODIFY `status` ENUM('PREPARING','SHIPPING','COMPLETED','CANCELLED','CANCELLATION_REQUESTED','REFUNDED','RETURNED') NOT NULL DEFAULT 'PREPARING'");
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query("SELECT COUNT(*) AS count FROM `orders` WHERE `status`='RETURNED'") as { count: number }[];
    if (Number(rows[0]?.count ?? 0) > 0) throw new Error('Cannot remove RETURNED while orders use it.');
    await queryRunner.query("ALTER TABLE `orders` MODIFY `status` ENUM('PREPARING','SHIPPING','COMPLETED','CANCELLED','CANCELLATION_REQUESTED','REFUNDED') NOT NULL DEFAULT 'PREPARING'");
  }
}
