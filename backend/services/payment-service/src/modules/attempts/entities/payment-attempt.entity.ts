import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('payment_attempts')
export class PaymentAttempt {
  @PrimaryColumn({ type: 'varchar', length: 36 }) id!: string;
  @Column({ type: 'varchar', length: 36 }) paymentId!: string;
  @Column({ type: 'varchar', length: 64, unique: true }) requestId!: string;
  @Column({ type: 'varchar', length: 24 }) status!: 'CREATING' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN';
  @Column({ type: 'varchar', length: 24 }) createdAt!: string;
  @Column({ type: 'text', nullable: true }) payUrl?: string | null;
  @Column({ type: 'varchar', length: 24, nullable: true }) lastQueriedAt?: string | null;
}

