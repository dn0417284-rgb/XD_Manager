import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { RefundAccount } from './refund-account.entity';

@Entity('refunds')
export class Refund {
  @PrimaryColumn({ type: 'varchar', length: 36 }) id!: string;
  @Column({ type: 'varchar', length: 36 }) collectionId!: string;
  @Column({ type: 'varchar', length: 36 }) paymentId!: string;
  @Column({ type: 'varchar', length: 200, unique: true }) caseId!: string;
  @Column({ type: 'int' }) amount!: number;
  @Column({ type: 'varchar', length: 500 }) reason!: string;
  @Column({ type: 'simple-json' }) bankAccount!: RefundAccount;
  @Column({ type: 'varchar', length: 24 }) status!: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUCCEEDED' | 'FAILED';
  @Column({ type: 'varchar', length: 24 }) createdAt!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) approvedBy?: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) decisionReason?: string | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) transferRef?: string | null;
  @Column({ type: 'boolean' }) simulated!: boolean;
}

