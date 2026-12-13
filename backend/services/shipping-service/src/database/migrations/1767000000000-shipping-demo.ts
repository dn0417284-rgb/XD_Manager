import { MigrationInterface, QueryRunner } from 'typeorm';

export class ShippingDemo1767000000000 implements MigrationInterface {
  name = 'ShippingDemo1767000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS \`shipments\` (
      \`id\` CHAR(36) NOT NULL,
      \`sales_order_id\` CHAR(36) NOT NULL,
      \`customer_id\` CHAR(36) NOT NULL,
      \`tracking_code\` VARCHAR(40) NOT NULL,
      \`status\` ENUM('awaiting_pickup','picked_up','in_transit','delivered','delivery_failed','returned','cancelled') NOT NULL DEFAULT 'awaiting_pickup',
      \`recipient\` VARCHAR(120) NOT NULL,
      \`phone\` VARCHAR(32) NOT NULL,
      \`address_text\` TEXT NOT NULL,
      \`payment_method\` ENUM('COD','MOMO') NOT NULL,
      \`order_total\` DECIMAL(20,0) NOT NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_shipments_order\` (\`sales_order_id\`),
      UNIQUE KEY \`uq_shipments_tracking_code\` (\`tracking_code\`),
      KEY \`idx_shipments_customer_created\` (\`customer_id\`, \`created_at\`),
      CONSTRAINT \`chk_shipments_order_total\` CHECK (\`order_total\` >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS \`shipment_status_history\` (
      \`id\` CHAR(36) NOT NULL,
      \`shipment_id\` CHAR(36) NOT NULL,
      \`status\` ENUM('awaiting_pickup','picked_up','in_transit','delivered','delivery_failed','returned','cancelled') NOT NULL,
      \`note\` VARCHAR(500) NULL,
      \`changed_by\` CHAR(36) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      KEY \`idx_shipment_history_shipment_created\` (\`shipment_id\`, \`created_at\`),
      CONSTRAINT \`fk_shipment_history_shipment\` FOREIGN KEY (\`shipment_id\`) REFERENCES \`shipments\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `shipment_status_history`');
    await queryRunner.query('DROP TABLE IF EXISTS `shipments`');
  }
}
