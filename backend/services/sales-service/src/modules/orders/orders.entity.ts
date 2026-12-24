import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn } from 'typeorm';

export const ORDER_STATUSES = ['PREPARING', 'SHIPPING', 'COMPLETED', 'CANCELLED', 'CANCELLATION_REQUESTED', 'REFUNDED', 'RETURNED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];


@Entity('orders')
export class OrderEntity {
  @PrimaryColumn({ name: 'id', type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'status', type: 'enum', enum: ORDER_STATUSES, default: 'PREPARING' })
  status!: OrderStatus;


  @Index('idx_orders_user_id')
  @Column({ name: 'user_id', type: 'char', length: 36, nullable: true })
  userId!: string | null;

  @Index('idx_orders_created_at')
  @Column({ name: 'created_at', type: 'datetime', precision: 3, default: () => 'CURRENT_TIMESTAMP(3)' })
  createdAt!: Date;

  @Column({ name: 'total', type: 'decimal', precision: 20, scale: 0 })
  total!: string;

  @Column({ name: 'delivery_recipient', type: 'varchar', length: 120, nullable: true })
  deliveryRecipient!: string | null;

  @Column({ name: 'delivery_phone', type: 'varchar', length: 32, nullable: true })
  deliveryPhone!: string | null;

  @Column({ name: 'delivery_address_text', type: 'text', nullable: true })
  deliveryAddressText!: string | null;

  @OneToMany(() => OrderItemEntity, (item) => item.order, { cascade: ['insert'] })
  items!: OrderItemEntity[];
}

@Entity('order_items')
export class OrderItemEntity {
  @PrimaryColumn({ name: 'order_id', type: 'char', length: 36 })
  orderId!: string;

  @PrimaryColumn({ name: 'product_id', type: 'varchar', length: 32 })
  productId!: string;

  @Column({ name: 'name', type: 'varchar', length: 255 })
  name!: string;

  @Column({ name: 'quantity', type: 'int' })
  quantity!: number;

  @Column({ name: 'unit_price', type: 'decimal', precision: 15, scale: 0 })
  unitPrice!: string;

  @ManyToOne(() => OrderEntity, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order!: OrderEntity;
}

export interface OrderLine {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  status: OrderStatus;
  createdAt: string;
  total: number;
  items: OrderLine[];
  paymentId?: string;
  paymentMethod?: 'MOMO' | 'COD';
  checkoutUrl?: string | null;
  shipment?: { trackingCode: string; status: string };
}

export function toOrder(entity: OrderEntity): Order {
  return {
    id: entity.id,
    status: entity.status,
    createdAt: entity.createdAt.toISOString(),
    total: Number(entity.total),
    items: (entity.items ?? []).map((item) => ({
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
    })),
  };
}
