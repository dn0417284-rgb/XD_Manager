import { MigrationInterface, QueryRunner } from 'typeorm';

const STATUSES = ['READY_TO_PICK', 'PICKED', 'DELIVERING', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'DELIVERED', 'CANCELLED'];

export class ReturnShipmentStatuses1768200000000 implements MigrationInterface {
  name = 'ReturnShipmentStatuses1768200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const values = STATUSES.map(status => `'${status}'`).join(',');
    for (const table of ['shipments', 'shipment_status_history']) {
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`status\` ENUM(${values}) NOT NULL`);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['shipments', 'shipment_status_history']) {
      const rows = await queryRunner.query(`SELECT COUNT(*) AS count FROM \`${table}\` WHERE \`status\` IN ('DELIVERY_FAILED','RETURNING','RETURNED','CANCELLED')`) as { count: number }[];
      if (Number(rows[0]?.count ?? 0) > 0) throw new Error(`Cannot remove return shipment statuses while ${table} contains them.`);
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`status\` ENUM('READY_TO_PICK','PICKED','DELIVERING','DELIVERED') NOT NULL${table === 'shipments' ? " DEFAULT 'READY_TO_PICK'" : ''}`);
    }
  }
}
