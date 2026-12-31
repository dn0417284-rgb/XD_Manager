import { MigrationInterface, QueryRunner } from 'typeorm';

const TABLES = ['stock_balances', 'reservation_items', 'stock_movements', 'stock_count_items', 'inventory_locks'];

export class CatalogProductCodes1764400000000 implements MigrationInterface {
  name = 'CatalogProductCodes1764400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      if (!(await queryRunner.hasColumn(table, 'product_id'))) throw new Error(`Migration yêu cầu cột ${table}.product_id.`);
      const tooLong = await queryRunner.query(`SELECT 1 FROM \`${table}\` WHERE CHAR_LENGTH(product_id) > 32 LIMIT 1`);
      if (Array.isArray(tooLong) && tooLong.length) {
        throw new Error(`Không thể đổi ${table}.product_id sang mã Catalog 32 ký tự: đang có dữ liệu dài hơn 32 ký tự. Hãy ánh xạ các mã này về product.id trong Catalog rồi chạy lại migration.`);
      }
    }
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`product_id\` VARCHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL`);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE \`${table}\` MODIFY \`product_id\` CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs NOT NULL`);
    }
  }
}
