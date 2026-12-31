import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, UpdateDateColumn } from 'typeorm';

export const SHIPMENT_STATUSES = ['READY_TO_PICK', 'PICKED', 'DELIVERING', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'DELIVERED'] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

@Entity('shipments')
@Index('uq_shipments_order', ['salesOrderId'], { unique: true })
@Index('uq_shipments_tracking_code', ['trackingCode'], { unique: true })
@Index('idx_shipments_customer_created', ['customerId', 'createdAt'])
export class ShipmentEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'sales_order_id', type: 'char', length: 36 })
  salesOrderId!: string;

  @Column({ name: 'customer_id', type: 'char', length: 36 })
  customerId!: string;

  @Column({ name: 'tracking_code', type: 'varchar', length: 40 })
  trackingCode!: string;

  @Column({ type: 'enum', enum: SHIPMENT_STATUSES, default: 'READY_TO_PICK' })
  status!: ShipmentStatus;

  @Column({ type: 'varchar', length: 120 })
  recipient!: string;

  @Column({ type: 'varchar', length: 32 })
  phone!: string;

  @Column({ name: 'address_text', type: 'text' })
  addressText!: string;

  @Column({ name: 'payment_method', type: 'enum', enum: ['COD', 'MOMO'] })
  paymentMethod!: 'COD' | 'MOMO';

  @Column({ name: 'order_total', type: 'decimal', precision: 20, scale: 0 })
  orderTotal!: string;

  @OneToMany(() => ShipmentStatusHistoryEntity, history => history.shipment, { cascade: ['insert'] })
  history!: ShipmentStatusHistoryEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}

@Entity('shipment_status_history')
@Index('idx_shipment_history_shipment_created', ['shipmentId', 'createdAt'])
export class ShipmentStatusHistoryEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'shipment_id', type: 'char', length: 36 })
  shipmentId!: string;

  @ManyToOne(() => ShipmentEntity, shipment => shipment.history, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shipment_id' })
  shipment!: ShipmentEntity;

  @Column({ type: 'enum', enum: SHIPMENT_STATUSES })
  status!: ShipmentStatus;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note!: string | null;

  @Column({ name: 'failure_reason', type: 'varchar', length: 500, nullable: true })
  failureReason!: string | null;

  @Column({ name: 'changed_by', type: 'char', length: 36, nullable: true })
  changedBy!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}

export interface ShipmentDto {
  id: string;
  salesOrderId: string;
  trackingCode: string;
  status: ShipmentStatus;
  createdAt: string;
  updatedAt: string;
  history?: { status: ShipmentStatus; note: string | null; createdAt: string }[];
}

export interface OwnerShipmentDto extends ShipmentDto {
  customerId: string;
  recipient: string;
  phone: string;
  addressText: string;
  paymentMethod: 'COD' | 'MOMO';
  orderTotal: number;
}

export function toShipmentDto(entity: ShipmentEntity, includeHistory = false): ShipmentDto {
  return { id: entity.id, salesOrderId: entity.salesOrderId, trackingCode: entity.trackingCode,
    status: entity.status, createdAt: entity.createdAt.toISOString(), updatedAt: entity.updatedAt.toISOString(),
    ...(includeHistory ? { history: [...(entity.history ?? [])].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map(row => ({ status: row.status, note: row.note, failureReason: row.failureReason, changedBy: row.changedBy, createdAt: row.createdAt.toISOString() })) } : {}) };
}

export function toOwnerShipmentDto(entity: ShipmentEntity): OwnerShipmentDto {
  return { ...toShipmentDto(entity), customerId: entity.customerId, recipient: entity.recipient, phone: entity.phone,
    addressText: entity.addressText, paymentMethod: entity.paymentMethod, orderTotal: Number(entity.orderTotal) };
}
