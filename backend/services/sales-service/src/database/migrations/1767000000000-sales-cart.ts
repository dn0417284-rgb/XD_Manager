import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalesCart1767000000000 implements MigrationInterface {
  name = 'SalesCart1767000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS \`cart_items\` (
      \`user_id\` CHAR(36) NOT NULL,
      \`product_id\` VARCHAR(32) NOT NULL,
      \`quantity\` INT NOT NULL,
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`user_id\`, \`product_id\`),
      KEY \`idx_cart_items_user\` (\`user_id\`),
      CONSTRAINT \`chk_cart_items_quantity\` CHECK (\`quantity\` BETWEEN 1 AND 1000)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `cart_items`');
  }
}
