import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('refund_accounts')
export class RefundAccount {
  @PrimaryColumn({ type: 'varchar', length: 36 }) id!: string;
  @Column({ type: 'varchar', length: 200 }) customerId!: string;
  @Column({ type: 'varchar', length: 100 }) bank!: string;
  @Column({ type: 'varchar', length: 34 }) accountNumber!: string;
  @Column({ type: 'varchar', length: 100 }) accountName!: string;
}

