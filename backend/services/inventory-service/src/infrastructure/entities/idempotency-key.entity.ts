import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

export type IdempotencyState = 'IN_PROGRESS' | 'COMPLETED';

/**
 * Idempotency scope (actor_id, route, key) UNIQUE; lưu request_hash,
 * state, response/status và expires_at. Khác payload cùng key trả 409.
 */
@Entity('idempotency_keys')
@Index('uq_idempotency_scope', ['actorId', 'route', 'key'], { unique: true })
export class IdempotencyKeyEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'actor_id', type: 'varchar', length: 64 })
  actorId!: string;

  @Column({ name: 'route', type: 'varchar', length: 200 })
  route!: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 200 })
  key!: string;

  @Column({ name: 'request_hash', type: 'char', length: 64 })
  requestHash!: string;

  @Column({ name: 'state', type: 'varchar', length: 20, default: 'IN_PROGRESS' })
  state!: IdempotencyState;

  @Column({ name: 'response_status', type: 'int', nullable: true })
  responseStatus!: number | null;

  @Column({ name: 'response_body', type: 'mediumtext', nullable: true })
  responseBody!: string | null;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3 })
  expiresAt!: Date;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
