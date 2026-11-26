import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('payment_audit')
export class Audit {
  @PrimaryColumn({ type: 'varchar', length: 36 }) id!: string;
  @Column({ type: 'varchar', length: 200 }) actorId!: string;
  @Column({ type: 'varchar', length: 100 }) action!: string;
  @Column({ type: 'varchar', length: 36 }) entityId!: string;
  @Column({ type: 'varchar', length: 24 }) at!: string;
}

