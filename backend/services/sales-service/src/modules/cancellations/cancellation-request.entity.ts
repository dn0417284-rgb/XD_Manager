import { Column, Entity, PrimaryColumn } from 'typeorm';

/** active_flag là cột sinh tự động trong DB (REQUESTED/APPROVED/EXECUTING) nên không ánh xạ. */
export type CancellationStatus = 'REQUESTED' | 'APPROVED' | 'EXECUTING' | 'REJECTED' | 'COMPLETED';

@Entity('cancellation_requests')
export class CancellationRequestEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'order_id', type: 'char', length: 36 }) orderId!: string;
  @Column({ name: 'customer_id', type: 'char', length: 36 }) customerId!: string;
  @Column({ type: 'text' }) reason!: string;
  @Column({ type: 'varchar', length: 20, default: 'REQUESTED' }) status!: CancellationStatus;
  @Column({ name: 'decided_by', type: 'char', length: 36, nullable: true }) decidedBy!: string | null;
  @Column({ name: 'decided_at', type: 'datetime', precision: 3, nullable: true }) decidedAt!: Date | null;
  @Column({ name: 'decision_note', type: 'text', nullable: true }) decisionNote!: string | null;
  @Column({ type: 'int', default: 1 }) version!: number;
  @Column({ name: 'created_at', type: 'datetime', precision: 3, insert: false, update: false }) createdAt!: Date;
}
