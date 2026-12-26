import { MigrationInterface, QueryRunner } from 'typeorm';

export class ProductReviews1767000000000 implements MigrationInterface {
  name = 'ProductReviews1767000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS \`product_reviews\` (
      \`id\` CHAR(36) NOT NULL,
      \`product_id\` VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL,
      \`user_id\` CHAR(36) NOT NULL,
      \`rating\` TINYINT NOT NULL,
      \`comment\` VARCHAR(1000) NULL,
      \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_product_reviews_user_product\` (\`user_id\`, \`product_id\`),
      KEY \`idx_product_reviews_product_created\` (\`product_id\`, \`created_at\`),
      CONSTRAINT \`chk_product_reviews_rating\` CHECK (\`rating\` BETWEEN 1 AND 5),
      CONSTRAINT \`fk_product_reviews_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `product_reviews`');
  }
}
