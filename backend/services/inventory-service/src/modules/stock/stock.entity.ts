import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** Loại biến động kho; ledger chỉ ghi thêm (append-only). */
export const MOVEMENT_TYPES = [
  'OPENING',
  'RECEIPT',
  'RETURN',
  'RESERVE',
  'RELEASE',
  'CONSUME',
  'ADJUSTMENT',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/** Loại thao tác; UNIQUE (source_service, source_id, operation_type) chống áp dụng lại. */
export const OPERATION_TYPES = [
  'OPENING',
  'RESERVE',
  'RELEASE',
  'CONSUME',
  'RECEIPT_APPLY',
  'RETURN_APPLY',
  'ADJUSTMENT',
] as const;
export type OperationType = (typeof OPERATION_TYPES)[number];

/**
 * Số dư tồn theo sản phẩm (một dòng/sản phẩm).
 * Ràng buộc: on_hand >= reserved >= 0; min_stock >= 0 (ngưỡng cảnh báo thấp).
 */
@Entity('stock_balances')
export class StockBalanceEntity {
  @PrimaryColumn({ name: 'product_id', type: 'char', length: 36 })
  productId!: string;

  @Column({ name: 'on_hand', type: 'decimal', precision: 18, scale: 3, default: 0 })
  onHand!: string;

  @Column({ name: 'reserved', type: 'decimal', precision: 18, scale: 3, default: 0 })
  reserved!: string;

  @Column({ name: 'min_stock', type: 'decimal', precision: 18, scale: 3, default: 0 })
  minStock!: string;

  @Column({ name: 'version', type: 'int', default: 1 })
  version!: number;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}

/**
 * Nhật ký biến động kho (ledger). Ghi cùng transaction với số dư; không sửa/xóa.
 * UNIQUE (operation_id, product_id, movement_type) bảo đảm một thao tác chỉ ghi một dòng.
 */
@Entity('stock_movements')
@Index('idx_movements_product_occurred', ['productId', 'occurredAt'])
export class StockMovementEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'operation_id', type: 'char', length: 36 })
  operationId!: string;

  @Column({ name: 'product_id', type: 'char', length: 36 })
  productId!: string;

  @Column({ name: 'movement_type', type: 'varchar', length: 20 })
  movementType!: MovementType;

  @Column({ name: 'on_hand_delta', type: 'decimal', precision: 18, scale: 3, default: 0 })
  onHandDelta!: string;

  @Column({ name: 'reserved_delta', type: 'decimal', precision: 18, scale: 3, default: 0 })
  reservedDelta!: string;

  @Column({ name: 'note', type: 'varchar', length: 255, nullable: true })
  note!: string | null;

  @Column({ name: 'occurred_at', type: 'datetime', precision: 3 })
  occurredAt!: Date;
}

/**
 * Nhật ký thao tác nghiệp vụ kho. UNIQUE (source_service, source_id, operation_type)
 * là chốt chống trùng lặp: retry cùng lệnh không bao giờ cộng/trừ kho kép.
 */
@Entity('stock_operations')
@Index('uq_stock_operations_source_type', ['sourceService', 'sourceId', 'operationType'], {
  unique: true,
})
export class StockOperationEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'source_service', type: 'varchar', length: 50 })
  sourceService!: string;

  @Column({ name: 'source_id', type: 'varchar', length: 64 })
  sourceId!: string;

  @Column({ name: 'operation_type', type: 'varchar', length: 30 })
  operationType!: OperationType;

  @Column({ name: 'reservation_id', type: 'char', length: 36, nullable: true })
  reservationId!: string | null;

  @Column({ name: 'result', type: 'json' })
  result!: object;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
