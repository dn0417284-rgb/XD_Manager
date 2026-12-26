import { MigrationInterface, QueryRunner } from 'typeorm';

export class Notifications1770000000000 implements MigrationInterface {
  name = 'Notifications1770000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS \`notifications\` (
      \`id\` CHAR(36) NOT NULL,
      \`recipient_id\` CHAR(36) NULL,
      \`recipient_role\` ENUM('CUSTOMER','WAREHOUSE','OWNER','ADMIN') NULL,
      \`type\` ENUM('ORDER_CREATED','ORDER_SHIPPING','ORDER_DELIVERED','ORDER_RETURN','LOW_STOCK','STOCK_COUNT_PENDING') NOT NULL,
      \`title\` VARCHAR(255) NOT NULL,
      \`message\` VARCHAR(1000) NOT NULL,
      \`link\` VARCHAR(500) NULL,
      \`is_read\` TINYINT(1) NOT NULL DEFAULT 0,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      KEY \`idx_notifications_recipient\` (\`recipient_id\`, \`is_read\`),
      KEY \`idx_notifications_role\` (\`recipient_role\`, \`is_read\`),
      KEY \`idx_notifications_created\` (\`created_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `notifications`');
  }
}
