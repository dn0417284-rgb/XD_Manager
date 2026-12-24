import { Column, Entity, Index, PrimaryColumn } from 'typeorm';


export const RESERVATION_STATUSES = ['ACTIVE', 'CONSUMED', 'RELEASED', 'RETURNED'] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];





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


@Entity('reservation_items')
export class ReservationItemEntity {
  @PrimaryColumn({ name: 'reservation_id', type: 'char', length: 36 })
  reservationId!: string;

  @PrimaryColumn({ name: 'product_id', type: 'varchar', length: 32, collation: 'utf8mb4_0900_as_cs' })
  productId!: string;

  @Column({ name: 'quantity', type: 'decimal', precision: 18, scale: 3 })
  quantity!: string;
}
