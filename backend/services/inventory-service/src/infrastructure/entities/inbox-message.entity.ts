import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Inbox chống xử lý trùng sự kiện nhận vào, unique theo (source, event_id).
 */
@Entity('inbox_messages')
@Index('uq_inbox_source_event', ['source', 'eventId'], { unique: true })
export class InboxMessageEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'source', type: 'varchar', length: 50 })
  source!: string;

  @Column({ name: 'event_id', type: 'varchar', length: 100 })
  eventId!: string;

  @Column({ name: 'event_type', type: 'varchar', length: 100, nullable: true })
  eventType!: string | null;

  @Column({ name: 'payload', type: 'json', nullable: true })
  payload!: Record<string, unknown> | null;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'RECEIVED' })
  status!: string;

  @Column({ name: 'received_at', type: 'datetime', precision: 3 })
  receivedAt!: Date;

  @Column({ name: 'processed_at', type: 'datetime', precision: 3, nullable: true })
  processedAt!: Date | null;
}
