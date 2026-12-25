import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReservationReturnedStatus1764500000000 implements MigrationInterface {
  name = 'ReservationReturnedStatus1764500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE `reservations` DROP CHECK `chk_reservations_status`');
    await queryRunner.query("ALTER TABLE `reservations` ADD CONSTRAINT `chk_reservations_status` CHECK (`status` IN ('ACTIVE','CONSUMED','RELEASED','RETURNED'))");
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query("SELECT COUNT(*) AS count FROM `reservations` WHERE `status`='RETURNED'") as { count: number }[];
    if (Number(rows[0]?.count ?? 0) > 0) throw new Error('Cannot remove RETURNED while reservations use it.');
    await queryRunner.query('ALTER TABLE `reservations` DROP CHECK `chk_reservations_status`');
    await queryRunner.query("ALTER TABLE `reservations` ADD CONSTRAINT `chk_reservations_status` CHECK (`status` IN ('ACTIVE','CONSUMED','RELEASED'))");
  }
}
