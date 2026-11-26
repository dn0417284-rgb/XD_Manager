import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** Trạng thái giữ hàng: ACTIVE → CONSUMED khi xuất; ACTIVE → RELEASED khi hủy/hết hạn. */
export const RESERVATION_STATUSES = ['ACTIVE', 'CONSUMED', 'RELEASED'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

/**
 * Giữ hàng cho một đơn/yêu cầu. UNIQUE (operation_id) bảo đảm lệnh giữ của Sales
 * áp dụng đúng một lần; UNIQUE (order_id) giữ một reservation hoạt động/đơn.
 */
@Entity('reservations')
@Index('idx_reservations_status_created', ['status', 'createdAt'])
export class ReservationEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'order_id', type: 'varchar', length: 64, nullable: true })
  orderId!: string | null;

  @Column({ name: 'operation_id', type: 'char', length: 36 })
  operationId!: string;

  @Column({ name: 'source_service', type: 'varchar', length: 50, default: 'sales' })
  sourceService!: string;

  @Column({ name: 'status', type: 'varchar', length: 20, default: 'ACTIVE' })
  status!: ReservationStatus;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3, nullable: true })
  expiresAt!: Date | null;

  @Column({ name: 'version', type: 'int', default: 1 })
  version!: number;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @Column({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}

/** Dòng giữ hàng; PK kép (reservation_id, product_id); quantity > 0. */
@Entity('reservation_items')
export class ReservationItemEntity {
  @PrimaryColumn({ name: 'reservation_id', type: 'char', length: 36 })
  reservationId!: string;

  @PrimaryColumn({ name: 'product_id', type: 'char', length: 36 })
  productId!: string;

  @Column({ name: 'quantity', type: 'decimal', precision: 18, scale: 3 })
  quantity!: string;
}
