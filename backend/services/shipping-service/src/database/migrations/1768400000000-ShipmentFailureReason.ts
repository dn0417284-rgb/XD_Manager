import { MigrationInterface, QueryRunner } from 'typeorm';

export class ShipmentFailureReason1768400000000 implements MigrationInterface {
  name = 'ShipmentFailureReason1768400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `shipment_status_history` ADD `failure_reason` varchar(500) NULL');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `shipment_status_history` DROP COLUMN `failure_reason`');
  }
}
