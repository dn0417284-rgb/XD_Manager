import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';

export const SUPPLIER_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

/**
 * Nhà cung cấp. Khi ngừng hợp tác chỉ chuyển status sang INACTIVE,
 * không xóa vật lý để bảo toàn lịch sử (SUP01).
 */
@Entity('suppliers')
export class SupplierEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Index('uq_suppliers_code', { unique: true })
  @Column({ name: 'code', type: 'varchar', length: 50 })
  code!: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'phone', type: 'varchar', length: 30, nullable: true })
  phone!: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email!: string | null;

  @Column({ name: 'address', type: 'varchar', length: 500, nullable: true })
  address!: string | null;

  @Column({ name: 'contact_name', type: 'varchar', length: 255, nullable: true })
  contactName!: string | null;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'ACTIVE' })
  status!: SupplierStatus;

  @Column({ name: 'version', type: 'int', default: 1 })
  version!: number;

  @Column({ name: 'created_by', type: 'char', length: 36, nullable: true })
  createdBy!: string | null;

  @Column({ name: 'updated_by', type: 'char', length: 36, nullable: true })
  updatedBy!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}

/**
 * Ánh xạ nhà cung cấp với sản phẩm cung ứng.
 * product_id là mã ngoài (cross-schema) nên KHÔNG tạo khóa ngoại.
 */
@Entity('supplier_products')
export class SupplierProductEntity {
  @PrimaryColumn({ name: 'supplier_id', type: 'char', length: 36 })
  supplierId!: string;

  @PrimaryColumn({ name: 'product_id', type: 'char', length: 36 })
  productId!: string;

  @Column({ name: 'supplier_sku', type: 'varchar', length: 100, nullable: true })
  supplierSku!: string | null;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @ManyToOne(() => SupplierEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'supplier_id' })
  supplier!: SupplierEntity;
}
