import type { MigrationInterface, QueryRunner } from 'typeorm';

// Bổ sung cơ chế giữ hàng có thời hạn (expires_at), trạng thái EXPIRED và bảng ghi nhận hàng hoàn hư hỏng/lỗi thời.
export class ReservationExpiry1768500000000 implements MigrationInterface {
  name = 'ReservationExpiry1768500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Đảm bảo cột expires_at tồn tại (thời điểm hết hạn giữ hàng).
    if (!(await queryRunner.hasColumn('reservations', 'expires_at'))) {
      await queryRunner.query('ALTER TABLE `reservations` ADD `expires_at` DATETIME(3) NULL');
    }

    // 2. Cho phép trạng thái EXPIRED khi hệ thống tự động giải phóng đơn quá hạn.
    await queryRunner.query('ALTER TABLE `reservations` DROP CHECK `chk_reservations_status`');
    await queryRunner.query(
      "ALTER TABLE `reservations` ADD CONSTRAINT `chk_reservations_status` CHECK (`status` IN ('ACTIVE','CONSUMED','RELEASED','RETURNED','EXPIRED'))",
    );

    // 3. Chỉ mục phục vụ scheduler quét nhanh các phiếu giữ hàng quá hạn.
    const indexRows = (await queryRunner.query(
      "SELECT COUNT(1) AS count FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'reservations' AND index_name = 'idx_reservations_status_expires'",
    )) as { count: number }[];
    if (Number(indexRows[0]?.count ?? 0) === 0) {
      await queryRunner.query(
        'CREATE INDEX `idx_reservations_status_expires` ON `reservations` (`status`, `expires_at`)',
      );
    }

    // 4. Bảng ghi nhận hàng hoàn trả hư hỏng / lỗi thời (không cộng lại tồn bán).
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`damaged_returns\` (
        \`id\` CHAR(36) NOT NULL,
        \`reservation_id\` CHAR(36) NULL,
        \`order_id\` VARCHAR(64) NULL,
        \`product_id\` VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL,
        \`quantity\` DECIMAL(18,3) NOT NULL,
        \`condition\` VARCHAR(20) NOT NULL,
        \`note\` VARCHAR(255) NULL,
        \`created_at\` DATETIME(3) NOT NULL,
        PRIMARY KEY (\`id\`),
        KEY \`idx_damaged_returns_created\` (\`created_at\`),
        KEY \`idx_damaged_returns_product\` (\`product_id\`),
        CONSTRAINT \`chk_damaged_returns_condition\` CHECK (\`condition\` IN ('DAMAGED','OBSOLETE')),
        CONSTRAINT \`chk_damaged_returns_qty\` CHECK (\`quantity\` > 0)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `damaged_returns`');

    const indexRows = (await queryRunner.query(
      "SELECT COUNT(1) AS count FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'reservations' AND index_name = 'idx_reservations_status_expires'",
    )) as { count: number }[];
    if (Number(indexRows[0]?.count ?? 0) > 0) {
      await queryRunner.query('DROP INDEX `idx_reservations_status_expires` ON `reservations`');
    }

    const expiredRows = (await queryRunner.query(
      "SELECT COUNT(1) AS count FROM `reservations` WHERE `status` = 'EXPIRED'",
    )) as { count: number }[];
    if (Number(expiredRows[0]?.count ?? 0) > 0) {
      throw new Error('Không thể thu hồi trạng thái EXPIRED khi còn phiếu giữ hàng đang dùng.');
    }
    await queryRunner.query('ALTER TABLE `reservations` DROP CHECK `chk_reservations_status`');
    await queryRunner.query(
      "ALTER TABLE `reservations` ADD CONSTRAINT `chk_reservations_status` CHECK (`status` IN ('ACTIVE','CONSUMED','RELEASED','RETURNED'))",
    );
  }
}
