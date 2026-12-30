import type { MigrationInterface, QueryRunner } from 'typeorm';

export class HasPassword1798000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('users', 'has_password'))) {
      await queryRunner.query('ALTER TABLE users ADD COLUMN has_password BOOLEAN NOT NULL DEFAULT TRUE');
    }
    // Older Google accounts had an unusable random password hash.
    await queryRunner.query(`UPDATE users u SET has_password = FALSE
      WHERE EXISTS (SELECT 1 FROM audit_logs a WHERE a.entity_id = u.id
        AND a.action = 'IDENTITY_REGISTER_GOOGLE' AND a.result = 'SUCCESS')
      AND NOT EXISTS (SELECT 1 FROM audit_logs a WHERE a.entity_id = u.id
        AND a.action IN ('IDENTITY_CHANGE_PASSWORD', 'IDENTITY_RESET_WAREHOUSE_PASSWORD')
        AND a.result = 'SUCCESS')`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE users DROP COLUMN has_password');
  }
}
