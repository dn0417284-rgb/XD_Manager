import { MigrationInterface, QueryRunner } from 'typeorm';

const OLD_STATUSES = ['awaiting_pickup', 'picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned', 'cancelled'];
const ALL_STATUSES = [...OLD_STATUSES, 'READY_TO_PICK', 'PICKED', 'DELIVERING', 'DELIVERED'];

export class ShippingLifecycle1768000000000 implements MigrationInterface {
  name = 'ShippingLifecycle1768000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const unsupportedByTable: string[] = [];
    for (const table of ['shipments', 'shipment_status_history']) {
      const rows = await queryRunner.query(`SELECT DISTINCT \`status\` FROM \`${table}\``) as { status: string }[];
      const unsupported = rows.map(row => row.status).filter(status => !['awaiting_pickup', 'picked_up', 'in_transit', 'delivered', 'READY_TO_PICK', 'PICKED', 'DELIVERING', 'DELIVERED'].includes(status));
      if (unsupported.length) unsupportedByTable.push(`${table}: ${unsupported.join(', ')}`);
    }
    if (unsupportedByTable.length) {
      throw new Error(`Không thể thu gọn trạng thái Shipping: ${unsupportedByTable.join('; ')} chưa có quy tắc ánh xạ nghiệp vụ.`);
    }

    for (const table of ['shipments', 'shipment_status_history']) {
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`status\` ENUM(${ALL_STATUSES.map(status => `'${status}'`).join(',')}) NOT NULL`);
      await queryRunner.query(`UPDATE \`${table}\` SET \`status\` = CASE
        WHEN \`status\` = 'awaiting_pickup' THEN 'READY_TO_PICK'
        WHEN \`status\` = 'picked_up' THEN 'PICKED'
        WHEN \`status\` = 'in_transit' THEN 'DELIVERING'
        WHEN \`status\` = 'delivered' THEN 'DELIVERED'
        ELSE \`status\` END`);
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`status\` ENUM('READY_TO_PICK','PICKED','DELIVERING','DELIVERED') NOT NULL`);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['shipments', 'shipment_status_history']) {
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`status\` ENUM(${ALL_STATUSES.map(status => `'${status}'`).join(',')}) NOT NULL`);
      await queryRunner.query(`UPDATE \`${table}\` SET \`status\` = CASE
        WHEN \`status\` = 'READY_TO_PICK' THEN 'awaiting_pickup'
        WHEN \`status\` = 'PICKED' THEN 'picked_up'
        WHEN \`status\` = 'DELIVERING' THEN 'in_transit'
        WHEN \`status\` = 'DELIVERED' THEN 'delivered'
        ELSE \`status\` END`);
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`status\` ENUM(${OLD_STATUSES.map(status => `'${status}'`).join(',')}) NOT NULL${table === 'shipments' ? " DEFAULT 'awaiting_pickup'" : ''}`);
    }
  }
}
