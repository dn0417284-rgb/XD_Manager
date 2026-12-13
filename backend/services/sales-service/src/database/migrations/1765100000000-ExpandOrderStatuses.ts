import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExpandOrderStatuses1765100000000 implements MigrationInterface {
  name = 'ExpandOrderStatuses1765100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`orders\` MODIFY \`status\` ENUM('received','confirmed','processing','shipping','completed','cancelled') NOT NULL DEFAULT 'received'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE \`orders\` SET \`status\`='received' WHERE \`status\` <> 'received'`);
    await queryRunner.query(`ALTER TABLE \`orders\` MODIFY \`status\` ENUM('received') NOT NULL DEFAULT 'received'`);
  }
}
