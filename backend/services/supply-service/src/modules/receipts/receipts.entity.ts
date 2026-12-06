import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';

export const RECEIPT_STATUSES = [
  'DRAFT',
  'CONFIRMING',
  'CONFIRMED',
  'CANCELLED',
] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/**
 * Phiếu nhập. Chứa snapshot nhà cung cấp để thay hồ sơ master
 * không làm đổi chứng từ cũ.
 */
@Entity('receipts')
@Index('idx_receipts_supplier_created', ['supplierId', 'createdAt'])
export class ReceiptEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Index('uq_receipts_code', { unique: true })
  @Column({ name: 'code', type: 'varchar', length: 50 })
  code!: string;

  @Column({ name: 'supplier_id', type: 'char', length: 36 })
  supplierId!: string;

  @Column({ name: 'supplier_code', type: 'varchar', length: 50 })
  supplierCode!: string;

  @Column({ name: 'supplier_name', type: 'varchar', length: 255 })
  supplierName!: string;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'DRAFT' })
  status!: ReceiptStatus;

  @Column({ name: 'note', type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  @Column({ name: 'confirmed_at', type: 'datetime', precision: 3, nullable: true })
  confirmedAt!: Date | null;

  @Index('uq_receipts_inventory_operation', { unique: true })
  @Column({ name: 'inventory_operation_id', type: 'char', length: 36, nullable: true })
  inventoryOperationId!: string | null;

  @Column({ name: 'version', type: 'int', default: 1 })
  version!: number;

  @Column({ name: 'created_by', type: 'char', length: 36, nullable: true })
  createdBy!: string | null;

  @Column({ name: 'confirmed_by', type: 'char', length: 36, nullable: true })
  confirmedBy!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;

  @OneToMany(() => ReceiptItemEntity, (item) => item.receipt)
  items!: ReceiptItemEntity[];
}

/**
 * Dòng phiếu nhập. planned_qty là dự kiến, accepted_qty là thực nhận
 * được chốt khi xác nhận. Tiền lưu DECIMAL(20,0) VND, số lượng DECIMAL(18,3).
 */
@Entity('receipt_items')
@Index('idx_receipt_items_receipt', ['receiptId'])
export class ReceiptItemEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'receipt_id', type: 'char', length: 36 })
  receiptId!: string;

  @Column({ name: 'product_id', type: 'char', length: 36 })
  productId!: string;

  @Column({ name: 'product_name', type: 'varchar', length: 255 })
  productName!: string;

  @Column({ name: 'unit_name', type: 'varchar', length: 50 })
  unitName!: string;

  @Column({ name: 'planned_qty', type: 'decimal', precision: 18, scale: 3, default: 0 })
  plannedQty!: string;

  @Column({ name: 'accepted_qty', type: 'decimal', precision: 18, scale: 3, default: 0 })
  acceptedQty!: string;

  @Column({ name: 'unit_cost', type: 'decimal', precision: 20, scale: 0, default: 0 })
  unitCost!: string;

  @Column({ name: 'line_total', type: 'decimal', precision: 20, scale: 0, default: 0 })
  lineTotal!: string;

  @Column({ name: 'note', type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;

  @ManyToOne(() => ReceiptEntity, (receipt) => receipt.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'receipt_id' })
  receipt!: ReceiptEntity;
}
