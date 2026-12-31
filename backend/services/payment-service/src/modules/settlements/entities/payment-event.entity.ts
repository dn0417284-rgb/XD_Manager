import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('payment_events')
export class PaymentEvent {
  @PrimaryColumn({ type: 'varchar', length: 36 }) id!: string;
  @Column({ type: 'varchar', length: 100 }) type!: string;
  @Column({ type: 'varchar', length: 36 }) aggregateId!: string;
  @Column({ type: 'varchar', length: 24 }) occurredAt!: string;
  @Column({ type: 'simple-json' }) payload!: unknown;
  @Column({ type: 'varchar', length: 24, nullable: true }) deliveredAt?: string | null;
}

