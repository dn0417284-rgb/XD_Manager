import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IdentityBaseline1764000000000 implements MigrationInterface {
  name = 'IdentityBaseline1764000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS roles (
      id VARCHAR(32) PRIMARY KEY,
      name VARCHAR(120) NOT NULL
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS users (
      id CHAR(36) PRIMARY KEY,
      email VARCHAR(254) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_users_email (email)
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS user_roles (
      user_id CHAR(36) NOT NULL,
      role_id VARCHAR(32) NOT NULL,
      PRIMARY KEY (user_id, role_id),
      CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles (id)
    ) ENGINE=InnoDB`);

    await this.addColumnIfMissing(queryRunner, 'users', 'display_name', 'VARCHAR(120) NOT NULL DEFAULT \'\'');
    await this.addColumnIfMissing(queryRunner, 'users', 'auth_version', 'INT UNSIGNED NOT NULL DEFAULT 1');
    await this.addColumnIfMissing(queryRunner, 'users', 'must_change_password', 'BOOLEAN NOT NULL DEFAULT FALSE');
    await this.addColumnIfMissing(queryRunner, 'users', 'is_active', 'BOOLEAN NOT NULL DEFAULT TRUE');
    await queryRunner.query(`UPDATE users SET email = LOWER(TRIM(email)) WHERE email <> LOWER(TRIM(email))`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS sessions (
      id CHAR(36) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      refresh_hash CHAR(64) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      revoked_at DATETIME(3) NULL,
      rotated_from CHAR(36) NULL,
      auth_version INT UNSIGNED NOT NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_sessions_refresh_hash (refresh_hash),
      KEY idx_sessions_user_expires (user_id, expires_at),
      CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS audit_logs (
      id CHAR(36) PRIMARY KEY,
      actor_id CHAR(36) NULL,
      action VARCHAR(80) NOT NULL,
      entity_type VARCHAR(80) NOT NULL,
      entity_id VARCHAR(80) NULL,
      result VARCHAR(20) NOT NULL,
      correlation_id VARCHAR(80) NULL,
      occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      redacted_detail JSON NULL,
      KEY idx_audit_entity (entity_type, entity_id, occurred_at)
    ) ENGINE=InnoDB`);

    await queryRunner.query(`INSERT INTO roles (id, name) VALUES
      ('ADMIN', 'Quản trị viên'),
      ('OWNER', 'Chủ cửa hàng'),
      ('WAREHOUSE', 'Nhân viên kho'),
      ('CUSTOMER', 'Khách hàng')
      ON DUPLICATE KEY UPDATE name = VALUES(name)`);

    // Legacy demo role "staff" has only the least-privilege target WAREHOUSE.
    await queryRunner.query(`INSERT IGNORE INTO user_roles (user_id, role_id)
      SELECT user_id, 'WAREHOUSE' FROM user_roles WHERE LOWER(role_id) = 'staff'`);
    await queryRunner.query(`INSERT IGNORE INTO user_roles (user_id, role_id)
      SELECT user_id, 'ADMIN' FROM user_roles WHERE LOWER(role_id) = 'admin'`);
    // await queryRunner.query(`DELETE FROM user_roles WHERE LOWER(role_id) IN ('admin', 'staff')`);
    // await queryRunner.query(`DELETE FROM roles WHERE LOWER(id) IN ('admin', 'staff')`);
    await queryRunner.query(`DELETE FROM user_roles WHERE BINARY role_id IN ('admin', 'staff')`);
    await queryRunner.query(`DELETE FROM roles WHERE BINARY id IN ('admin', 'staff')`);
    const unexpectedRoles = await queryRunner.query(`SELECT id FROM roles WHERE id NOT IN ('ADMIN', 'OWNER', 'WAREHOUSE', 'CUSTOMER')`);
    if (unexpectedRoles.length) {
      throw new Error(`Identity migration found unmapped role(s): ${unexpectedRoles.map((row: { id: string }) => row.id).join(', ')}. Map them explicitly before retrying.`);
    }
  }

  async down(): Promise<void> {
    // Forward-only: the migration may have upgraded an existing baseline schema.
    throw new Error('Identity baseline migration is forward-only; restore from backup to revert.');
  }

  private async addColumnIfMissing(queryRunner: QueryRunner, table: string, column: string, definition: string): Promise<void> {
    if (!(await queryRunner.hasColumn(table, column))) {
      await queryRunner.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
  }
}
