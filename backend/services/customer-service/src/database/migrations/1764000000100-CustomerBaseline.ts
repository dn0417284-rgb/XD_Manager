import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerBaseline1764000000100 implements MigrationInterface {
  name = 'CustomerBaseline1764000000100';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS customers (
      id CHAR(36) PRIMARY KEY,
      user_id CHAR(36) NOT NULL,
      name VARCHAR(120) NOT NULL,
      phone VARCHAR(32) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
      version INT UNSIGNED NOT NULL DEFAULT 1,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_customers_user (user_id)
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS customer_addresses (
      id CHAR(36) PRIMARY KEY,
      customer_id CHAR(36) NOT NULL,
      recipient VARCHAR(120) NOT NULL,
      phone VARCHAR(32) NOT NULL,
      address_text TEXT NOT NULL,
      provider_address_codes JSON NULL,
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      deleted_at DATETIME(3) NULL,
      default_customer_id CHAR(36) GENERATED ALWAYS AS (CASE WHEN is_default AND deleted_at IS NULL THEN customer_id ELSE NULL END) STORED,
      version INT UNSIGNED NOT NULL DEFAULT 1,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_customer_addresses_default (default_customer_id),
      KEY idx_customer_addresses_customer (customer_id),
      CONSTRAINT fk_customer_addresses_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS conversations (
      id CHAR(36) PRIMARY KEY,
      customer_id CHAR(36) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
      last_sequence BIGINT UNSIGNED NOT NULL DEFAULT 0,
      last_message_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_conversations_customer (customer_id),
      CONSTRAINT fk_conversations_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS conversation_reads (
      id CHAR(36) PRIMARY KEY,
      conversation_id CHAR(36) NOT NULL,
      user_id CHAR(36) NOT NULL,
      last_read_sequence BIGINT UNSIGNED NOT NULL DEFAULT 0,
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_conversation_reads_actor (conversation_id, user_id),
      CONSTRAINT fk_conversation_reads_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS messages (
      id CHAR(36) PRIMARY KEY,
      conversation_id CHAR(36) NOT NULL,
      sequence BIGINT UNSIGNED NOT NULL,
      sender_id CHAR(36) NOT NULL,
      client_message_id CHAR(36) NOT NULL,
      type VARCHAR(20) NOT NULL,
      body VARCHAR(4000) NOT NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_messages_idempotency (conversation_id, sender_id, client_message_id),
      UNIQUE KEY uq_messages_sequence (conversation_id, sequence),
      KEY idx_messages_history (conversation_id, sequence),
      CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS message_attachments (
      id CHAR(36) PRIMARY KEY,
      message_id CHAR(36) NOT NULL,
      sort_order TINYINT UNSIGNED NOT NULL,
      object_key VARCHAR(255) NOT NULL,
      mime VARCHAR(100) NOT NULL,
      size INT UNSIGNED NOT NULL,
      sha256 CHAR(64) NOT NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_message_attachments_object_key (object_key),
      UNIQUE KEY uq_message_attachments_order (message_id, sort_order),
      KEY idx_message_attachments_message (message_id),
      CONSTRAINT fk_message_attachments_message FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE
    ) ENGINE=InnoDB`);
  }

  async down(): Promise<void> {
    throw new Error('Customer baseline migration is forward-only; restore from backup to revert.');
  }
}
