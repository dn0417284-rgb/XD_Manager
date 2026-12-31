import { Column, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';


export const COUNT_STATUSES = [
  'DRAFT',
  'COUNTED',
  'APPROVED',
  'APPLYING',
  'APPLIED',
  'CANCELLED',
] as const;
export type CountStatus = (typeof COUNT_STATUSES)[number];





@Entity('stock_counts')
@Index('idx_stock_counts_status_created', ['status', 'createdAt'])
export class StockCountEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'code', type: 'varchar', length: 50 })
  code!: string;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'DRAFT' })
  status!: CountStatus;

  @Column({ name: 'note', type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  @Column({ name: 'counted_at', type: 'datetime', precision: 3, nullable: true })
  countedAt!: Date | null;

  @Column({ name: 'approved_by', type: 'char', length: 36, nullable: true })
  approvedBy!: string | null;

  @Column({ name: 'approved_at', type: 'datetime', precision: 3, nullable: true })
  approvedAt!: Date | null;

  @Column({ name: 'applied_at', type: 'datetime', precision: 3, nullable: true })
  appliedAt!: Date | null;

  @Column({ name: 'operation_id', type: 'char', length: 36, nullable: true })
  operationId!: string | null;

  @Column({ name: 'version', type: 'int', default: 1 })
  version!: number;

  @Column({ name: 'created_by', type: 'char', length: 36, nullable: true })
  createdBy!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}





@Entity('stock_count_items')
export class StockCountItemEntity {
  @PrimaryColumn({ name: 'count_id', type: 'char', length: 36 })
  countId!: string;

  @PrimaryColumn({ name: 'product_id', type: 'varchar', length: 32, collation: 'utf8mb4_0900_as_cs' })
  productId!: string;

  @Column({ name: 'system_qty', type: 'decimal', precision: 18, scale: 3, default: 0 })
  systemQty!: string;

  @Column({ name: 'counted_qty', type: 'decimal', precision: 18, scale: 3, nullable: true })
  countedQty!: string | null;

  @Column({ name: 'reason', type: 'varchar', length: 255, nullable: true })
  reason!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}


@Entity('stock_adjustments')
export class StockAdjustmentEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id!: string;

  @Column({ name: 'count_id', type: 'char', length: 36 })
  countId!: string;

  @Column({ name: 'operation_id', type: 'char', length: 36 })
  operationId!: string;

  @Column({ name: 'reason', type: 'varchar', length: 500, nullable: true })
  reason!: string | null;

  @Column({ name: 'approved_by', type: 'char', length: 36, nullable: true })
  approvedBy!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}





@Entity('inventory_locks')
export class InventoryLockEntity {
  @PrimaryColumn({ name: 'product_id', type: 'varchar', length: 32, collation: 'utf8mb4_0900_as_cs' })
  productId!: string;

  @Column({ name: 'count_id', type: 'char', length: 36 })
  countId!: string;

  @Column({ name: 'lease_until', type: 'datetime', precision: 3 })
  leaseUntil!: Date;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}
