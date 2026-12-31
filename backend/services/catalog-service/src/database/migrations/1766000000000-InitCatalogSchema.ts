import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitCatalogSchema1766000000000 implements MigrationInterface {
  name = 'InitCatalogSchema1766000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id VARCHAR(32) PRIMARY KEY,
        name VARCHAR(120) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS products (
        id VARCHAR(32) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        category_id VARCHAR(32) NOT NULL,
        unit VARCHAR(32) NOT NULL,
        price DECIMAL(15, 0) NOT NULL,
        brand VARCHAR(120) NULL,
        specification VARCHAR(500) NULL,
        CONSTRAINT chk_products_price CHECK (price >= 0),
        CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_cs
    `);
    if (!(await queryRunner.hasColumn('products', 'brand'))) await queryRunner.query('ALTER TABLE products ADD brand VARCHAR(120) NULL');
    if (!(await queryRunner.hasColumn('products', 'specification'))) await queryRunner.query('ALTER TABLE products ADD specification VARCHAR(500) NULL');
  }

  async down(): Promise<void> {

  }
}
