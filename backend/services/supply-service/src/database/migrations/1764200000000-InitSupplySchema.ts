import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Baseline schema xd_supply theo docs/05-thiet-ke-du-lieu.md.
 *
 * Quy ước kiểu dữ liệu:
 * - PK CHAR(36) UUID; mã hiển thị riêng UNIQUE.
 * - Số lượng DECIMAL(18,3); tiền tệ DECIMAL(20,0) VND.
 * - Thời gian DATETIME(3) lưu UTC (ứng dụng ghi giá trị UTC, không dùng NOW()).
 * - FK chỉ trong schema xd_supply; mã tham chiếu chéo schema không tạo FK.
 */
export class InitSupplySchema1764200000000 implements MigrationInterface {
  name = 'InitSupplySchema1764200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- Nghiệp vụ: nhà cung cấp -------------------------------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`suppliers\` (
        \`id\` CHAR(36) NOT NULL,
        \`code\` VARCHAR(50) NOT NULL,
        \`name\` VARCHAR(255) NOT NULL,
        \`phone\` VARCHAR(30) NULL,
        \`email\` VARCHAR(255) NULL,
        \`address\` VARCHAR(500) NULL,
        \`contact_name\` VARCHAR(255) NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
        \`version\` INT NOT NULL DEFAULT 1,
        \`created_by\` CHAR(36) NULL,
        \`updated_by\` CHAR(36) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_suppliers_code\` (\`code\`),
        CONSTRAINT \`chk_suppliers_status\` CHECK (\`status\` IN ('ACTIVE','INACTIVE'))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`supplier_products\` (
        \`supplier_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`supplier_sku\` VARCHAR(100) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`supplier_id\`, \`product_id\`),
        KEY \`idx_supplier_products_product\` (\`product_id\`),
        CONSTRAINT \`fk_supplier_products_supplier\` FOREIGN KEY (\`supplier_id\`)
          REFERENCES \`suppliers\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    // --- Nghiệp vụ: phiếu nhập ---------------------------------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`receipts\` (
        \`id\` CHAR(36) NOT NULL,
        \`code\` VARCHAR(50) NOT NULL,
        \`supplier_id\` CHAR(36) NOT NULL,
        \`supplier_code\` VARCHAR(50) NOT NULL,
        \`supplier_name\` VARCHAR(255) NOT NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
        \`note\` VARCHAR(500) NULL,
        \`confirmed_at\` DATETIME(3) NULL,
        \`inventory_operation_id\` CHAR(36) NULL,
        \`version\` INT NOT NULL DEFAULT 1,
        \`created_by\` CHAR(36) NULL,
        \`confirmed_by\` CHAR(36) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_receipts_code\` (\`code\`),
        UNIQUE KEY \`uq_receipts_inventory_operation\` (\`inventory_operation_id\`),
        KEY \`idx_receipts_supplier_created\` (\`supplier_id\`, \`created_at\`),
        KEY \`idx_receipts_status_created\` (\`status\`, \`created_at\`),
        CONSTRAINT \`chk_receipts_status\` CHECK (\`status\` IN ('DRAFT','CONFIRMING','CONFIRMED','CANCELLED')),
        CONSTRAINT \`fk_receipts_supplier\` FOREIGN KEY (\`supplier_id\`)
          REFERENCES \`suppliers\` (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`receipt_items\` (
        \`id\` CHAR(36) NOT NULL,
        \`receipt_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`product_name\` VARCHAR(255) NOT NULL,
        \`unit_name\` VARCHAR(50) NOT NULL,
        \`planned_qty\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`accepted_qty\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`unit_cost\` DECIMAL(20,0) NOT NULL DEFAULT 0,
        \`line_total\` DECIMAL(20,0) NOT NULL DEFAULT 0,
        \`note\` VARCHAR(500) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_receipt_items_receipt\` (\`receipt_id\`),
        CONSTRAINT \`chk_receipt_items_qty\` CHECK (\`planned_qty\` >= 0 AND \`accepted_qty\` >= 0),
        CONSTRAINT \`chk_receipt_items_cost\` CHECK (\`unit_cost\` >= 0 AND \`line_total\` >= 0),
        CONSTRAINT \`fk_receipt_items_receipt\` FOREIGN KEY (\`receipt_id\`)
          REFERENCES \`receipts\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    // --- Hạ tầng bền vững ---------------------------------------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`outbox_messages\` (
        \`id\` CHAR(36) NOT NULL,
        \`aggregate_type\` VARCHAR(50) NOT NULL,
        \`aggregate_id\` CHAR(36) NOT NULL,
        \`event_type\` VARCHAR(100) NOT NULL,
        \`target_service\` VARCHAR(50) NOT NULL,
        \`target_path\` VARCHAR(255) NOT NULL,
        \`payload\` JSON NOT NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        \`attempt_count\` INT NOT NULL DEFAULT 0,
        \`next_attempt_at\` DATETIME(3) NOT NULL,
        \`lease_until\` DATETIME(3) NULL,
        \`last_error\` TEXT NULL,
        \`delivered_at\` DATETIME(3) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_outbox_status_next_attempt\` (\`status\`, \`next_attempt_at\`),
        CONSTRAINT \`chk_outbox_status\` CHECK (\`status\` IN ('PENDING','SENT','FAILED'))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`inbox_messages\` (
        \`id\` CHAR(36) NOT NULL,
        \`source\` VARCHAR(50) NOT NULL,
        \`event_id\` VARCHAR(100) NOT NULL,
        \`event_type\` VARCHAR(100) NULL,
        \`payload\` JSON NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'RECEIVED',
        \`received_at\` DATETIME(3) NOT NULL,
        \`processed_at\` DATETIME(3) NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_inbox_source_event\` (\`source\`, \`event_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`idempotency_keys\` (
        \`id\` CHAR(36) NOT NULL,
        \`actor_id\` VARCHAR(64) NOT NULL,
        \`route\` VARCHAR(200) NOT NULL,
        \`idempotency_key\` VARCHAR(200) NOT NULL,
        \`request_hash\` CHAR(64) NOT NULL,
        \`state\` VARCHAR(20) NOT NULL DEFAULT 'IN_PROGRESS',
        \`response_status\` INT NULL,
        \`response_body\` MEDIUMTEXT NULL,
        \`expires_at\` DATETIME(3) NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_idempotency_scope\` (\`actor_id\`, \`route\`, \`idempotency_key\`),
        CONSTRAINT \`chk_idempotency_state\` CHECK (\`state\` IN ('IN_PROGRESS','COMPLETED'))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`audit_logs\` (
        \`id\` CHAR(36) NOT NULL,
        \`actor_id\` VARCHAR(64) NULL,
        \`action\` VARCHAR(100) NOT NULL,
        \`entity_type\` VARCHAR(50) NOT NULL,
        \`entity_id\` VARCHAR(64) NULL,
        \`result\` VARCHAR(20) NOT NULL,
        \`correlation_id\` VARCHAR(64) NULL,
        \`redacted_detail\` TEXT NULL,
        \`occurred_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_audit_logs_entity\` (\`entity_type\`, \`entity_id\`, \`occurred_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `audit_logs`');
    await queryRunner.query('DROP TABLE IF EXISTS `idempotency_keys`');
    await queryRunner.query('DROP TABLE IF EXISTS `inbox_messages`');
    await queryRunner.query('DROP TABLE IF EXISTS `outbox_messages`');
    await queryRunner.query('DROP TABLE IF EXISTS `receipt_items`');
    await queryRunner.query('DROP TABLE IF EXISTS `receipts`');
    await queryRunner.query('DROP TABLE IF EXISTS `supplier_products`');
    await queryRunner.query('DROP TABLE IF EXISTS `suppliers`');
  }
}
