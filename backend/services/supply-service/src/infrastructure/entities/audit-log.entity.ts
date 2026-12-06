import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Nhật ký nghiệp vụ append-only cho thao tác tiền/kho/quyền.
 * Không cung cấp API sửa/xóa tùy ý.
 */
@Entity('audit_logs')
@Index('idx_audit_logs_entity', ['entityType', 'entityId', 'occurredAt'])
export class AuditLogEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'actor_id', type: 'varchar', length: 64, nullable: true })
  actorId!: string | null;

  @Column({ name: 'action', type: 'varchar', length: 100 })
  action!: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 50 })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'varchar', length: 64, nullable: true })
  entityId!: string | null;

  @Column({ name: 'result', type: 'varchar', length: 20 })
  result!: string;

  @Column({ name: 'correlation_id', type: 'varchar', length: 64, nullable: true })
  correlationId!: string | null;

  @Column({ name: 'redacted_detail', type: 'text', nullable: true })
  redactedDetail!: string | null;

  @Column({ name: 'occurred_at', type: 'datetime', precision: 3 })
  occurredAt!: Date;
}
