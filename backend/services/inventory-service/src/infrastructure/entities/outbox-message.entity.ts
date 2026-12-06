import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

export type OutboxStatus = 'PENDING' | 'SENT' | 'FAILED';

/**
 * Outbox ghi cùng transaction với dữ liệu nghiệp vụ; worker gửi HTTP nội bộ
 * (at-least-once). Consumer phải idempotent qua operationId/eventId.
 */
@Entity('outbox_messages')
@Index('idx_outbox_status_next_attempt', ['status', 'nextAttemptAt'])
export class OutboxMessageEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'aggregate_type', type: 'varchar', length: 50 })
  aggregateType!: string;

  @Column({ name: 'aggregate_id', type: 'char', length: 36 })
  aggregateId!: string;

  @Column({ name: 'event_type', type: 'varchar', length: 100 })
  eventType!: string;

  @Column({ name: 'target_service', type: 'varchar', length: 50 })
  targetService!: string;

  @Column({ name: 'target_path', type: 'varchar', length: 255 })
  targetPath!: string;

  @Column({ name: 'payload', type: 'json' })
  payload!: object;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'PENDING' })
  status!: OutboxStatus;

  @Column({ name: 'attempt_count', type: 'int', default: 0 })
  attemptCount!: number;

  @Column({ name: 'next_attempt_at', type: 'datetime', precision: 3 })
  nextAttemptAt!: Date;

  @Column({ name: 'lease_until', type: 'datetime', precision: 3, nullable: true })
  leaseUntil!: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError!: string | null;

  @Column({ name: 'delivered_at', type: 'datetime', precision: 3, nullable: true })
  deliveredAt!: Date | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
