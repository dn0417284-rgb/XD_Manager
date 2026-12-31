import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductDemands1769000000000 implements MigrationInterface {
  name = 'ProductDemands1769000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS \`product_demands\` (
      \`id\` CHAR(36) NOT NULL,
      \`keyword\` VARCHAR(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
      \`search_count\` INT NOT NULL DEFAULT 1,
      \`last_user_id\` CHAR(36) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_product_demands_keyword\` (\`keyword\`),
      KEY \`idx_product_demands_count\` (\`search_count\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `product_demands`');
  }
}
