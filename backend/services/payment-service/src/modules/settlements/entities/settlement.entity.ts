import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('cod_settlements')
export class Settlement {
  @PrimaryColumn({ type: 'varchar', length: 36 }) id!: string;
  @Column({ type: 'varchar', length: 36, unique: true }) collectionId!: string;
  @Column({ type: 'varchar', length: 200, unique: true }) reference!: string;
  @Column({ type: 'int' }) grossAmount!: number;
  @Column({ type: 'int' }) fee!: number;
  @Column({ type: 'int' }) netAmount!: number;
  @Column({ type: 'varchar', length: 24 }) createdAt!: string;
}

