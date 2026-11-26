import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Baseline schema xd_inventory theo docs/05-thiet-ke-du-lieu.md.
 *
 * Quy ước kiểu dữ liệu:
 * - PK CHAR(36) UUID; mã hiển thị riêng UNIQUE.
 * - Số lượng DECIMAL(18,3); tiền tệ DECIMAL(20,0) VND.
 * - Thời gian DATETIME(3) lưu UTC (ứng dụng ghi giá trị UTC, không dùng NOW()).
 * - FK chỉ trong schema xd_inventory; mã tham chiếu chéo schema (order_id, receipt_id...)
 *   không tạo FK để giữ liên kết lỏng lẻo giữa các dịch vụ.
 */
export class InitInventorySchema1764300000000 implements MigrationInterface {
  name = 'InitInventorySchema1764300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- Nghiệp vụ kho: số dư tồn -------------------------------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`stock_balances\` (
        \`product_id\` CHAR(36) NOT NULL,
        \`on_hand\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`reserved\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`min_stock\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`version\` INT NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`product_id\`),
        CONSTRAINT \`chk_stock_balances_qty\` CHECK (
          \`on_hand\` >= 0 AND \`reserved\` >= 0 AND \`on_hand\` >= \`reserved\` AND \`min_stock\` >= 0
        )
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    // --- Nghiệp vụ: giữ hàng ------------------------------------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`reservations\` (
        \`id\` CHAR(36) NOT NULL,
        \`order_id\` VARCHAR(64) NULL,
        \`operation_id\` CHAR(36) NOT NULL,
        \`source_service\` VARCHAR(50) NOT NULL DEFAULT 'sales',
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
        \`expires_at\` DATETIME(3) NULL,
        \`version\` INT NOT NULL DEFAULT 1,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_reservations_operation\` (\`operation_id\`),
        UNIQUE KEY \`uq_reservations_order\` (\`order_id\`),
        KEY \`idx_reservations_status_created\` (\`status\`, \`created_at\`),
        CONSTRAINT \`chk_reservations_status\` CHECK (\`status\` IN ('ACTIVE','CONSUMED','RELEASED'))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`reservation_items\` (
        \`reservation_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`quantity\` DECIMAL(18,3) NOT NULL,
        PRIMARY KEY (\`reservation_id\`, \`product_id\`),
        KEY \`idx_reservation_items_product\` (\`product_id\`),
        CONSTRAINT \`chk_reservation_items_qty\` CHECK (\`quantity\` > 0),
        CONSTRAINT \`fk_reservation_items_reservation\` FOREIGN KEY (\`reservation_id\`)
          REFERENCES \`reservations\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    // --- Nghiệp vụ: nhật ký thao tác & ledger biến động ----------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`stock_operations\` (
        \`id\` CHAR(36) NOT NULL,
        \`source_service\` VARCHAR(50) NOT NULL,
        \`source_id\` VARCHAR(64) NOT NULL,
        \`operation_type\` VARCHAR(30) NOT NULL,
        \`reservation_id\` CHAR(36) NULL,
        \`result\` JSON NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_stock_operations_source_type\` (\`source_service\`, \`source_id\`, \`operation_type\`),
        KEY \`idx_stock_operations_created\` (\`created_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`stock_movements\` (
        \`id\` CHAR(36) NOT NULL,
        \`operation_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`movement_type\` VARCHAR(20) NOT NULL,
        \`on_hand_delta\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`reserved_delta\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`note\` VARCHAR(255) NULL,
        \`occurred_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_movements_operation_product_type\` (\`operation_id\`, \`product_id\`, \`movement_type\`),
        KEY \`idx_movements_product_occurred\` (\`product_id\`, \`occurred_at\`),
        KEY \`idx_movements_occurred\` (\`occurred_at\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    // --- Nghiệp vụ: kiểm kê & điều chỉnh ------------------------------------
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`stock_counts\` (
        \`id\` CHAR(36) NOT NULL,
        \`code\` VARCHAR(50) NOT NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
        \`note\` VARCHAR(500) NULL,
        \`counted_at\` DATETIME(3) NULL,
        \`approved_by\` CHAR(36) NULL,
        \`approved_at\` DATETIME(3) NULL,
        \`applied_at\` DATETIME(3) NULL,
        \`operation_id\` CHAR(36) NULL,
        \`version\` INT NOT NULL DEFAULT 1,
        \`created_by\` CHAR(36) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_stock_counts_code\` (\`code\`),
        UNIQUE KEY \`uq_stock_counts_operation\` (\`operation_id\`),
        KEY \`idx_stock_counts_status_created\` (\`status\`, \`created_at\`),
        CONSTRAINT \`chk_stock_counts_status\` CHECK (
          \`status\` IN ('DRAFT','COUNTED','APPROVED','APPLYING','APPLIED','CANCELLED')
        )
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`stock_count_items\` (
        \`count_id\` CHAR(36) NOT NULL,
        \`product_id\` CHAR(36) NOT NULL,
        \`system_qty\` DECIMAL(18,3) NOT NULL DEFAULT 0,
        \`counted_qty\` DECIMAL(18,3) NULL,
        \`reason\` VARCHAR(255) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`count_id\`, \`product_id\`),
        KEY \`idx_stock_count_items_product\` (\`product_id\`),
        CONSTRAINT \`chk_stock_count_items_qty\` CHECK (\`system_qty\` >= 0),
        CONSTRAINT \`fk_stock_count_items_count\` FOREIGN KEY (\`count_id\`)
          REFERENCES \`stock_counts\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`stock_adjustments\` (
        \`id\` CHAR(36) NOT NULL,
        \`count_id\` CHAR(36) NOT NULL,
        \`operation_id\` CHAR(36) NOT NULL,
        \`reason\` VARCHAR(500) NULL,
        \`approved_by\` CHAR(36) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_stock_adjustments_count\` (\`count_id\`),
        UNIQUE KEY \`uq_stock_adjustments_operation\` (\`operation_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`inventory_locks\` (
        \`product_id\` CHAR(36) NOT NULL,
        \`count_id\` CHAR(36) NOT NULL,
        \`lease_until\` DATETIME(3) NOT NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        \`updated_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`product_id\`),
        KEY \`idx_inventory_locks_count\` (\`count_id\`)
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
    await queryRunner.query('DROP TABLE IF EXISTS `inventory_locks`');
    await queryRunner.query('DROP TABLE IF EXISTS `stock_adjustments`');
    await queryRunner.query('DROP TABLE IF EXISTS `stock_count_items`');
    await queryRunner.query('DROP TABLE IF EXISTS `stock_counts`');
    await queryRunner.query('DROP TABLE IF EXISTS `stock_movements`');
    await queryRunner.query('DROP TABLE IF EXISTS `stock_operations`');
    await queryRunner.query('DROP TABLE IF EXISTS `reservation_items`');
    await queryRunner.query('DROP TABLE IF EXISTS `reservations`');
    await queryRunner.query('DROP TABLE IF EXISTS `stock_balances`');
  }
}
