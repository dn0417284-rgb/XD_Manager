import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { OrderItemEntity } from './order-item.entity';

@Entity({ name: 'orders' })
export class OrderEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ type: 'varchar', length: 32, unique: true })
  code!: string;

  @Column({ name: 'quote_id', type: 'char', length: 36, unique: true })
  quoteId!: string;

  @Column({ name: 'customer_id', type: 'char', length: 36 })
  customerId!: string;

  @Column({ type: 'varchar', length: 35 })
  status!: string;

  @Column({ name: 'payment_method', type: 'varchar', length: 20 })
  paymentMethod!: 'ONLINE' | 'COD';

  @Column({ name: 'goods_subtotal', type: 'decimal', precision: 20, scale: 0 })
  goodsSubtotal!: string;

  @Column({ name: 'product_discount_total', type: 'decimal', precision: 20, scale: 0, default: '0' })
  productDiscountTotal!: string;

  @Column({ name: 'coupon_id', type: 'char', length: 36, nullable: true })
  couponId!: string | null;

  @Column({ name: 'coupon_code_snapshot', type: 'varchar', length: 50, nullable: true })
  couponCodeSnapshot!: string | null;

  @Column({ name: 'coupon_discount_total', type: 'decimal', precision: 20, scale: 0, default: '0' })
  couponDiscountTotal!: string;

  @Column({ name: 'shipping_fee', type: 'decimal', precision: 20, scale: 0, default: '0' })
  shippingFee!: string;

  @Column({ name: 'grand_total', type: 'decimal', precision: 20, scale: 0 })
  grandTotal!: string;

  @Column({ name: 'recipient_snapshot', type: 'simple-json' })
  recipientSnapshot!: Record<string, unknown>;

  @Column({ name: 'customer_note', type: 'text', nullable: true })
  customerNote!: string | null;

  @Column({ name: 'reservation_id', type: 'char', length: 36, nullable: true })
  reservationId!: string | null;

  @Column({ name: 'payment_deadline', type: 'datetime', precision: 3, nullable: true })
  paymentDeadline!: Date | null;

  @Column({ name: 'confirmation_deadline', type: 'datetime', precision: 3, nullable: true })
  confirmationDeadline!: Date | null;

  @Column({ name: 'delivered_at', type: 'datetime', precision: 3, nullable: true })
  deliveredAt!: Date | null;

  @Column({ name: 'acceptance_deadline', type: 'datetime', precision: 3, nullable: true })
  acceptanceDeadline!: Date | null;

  @Column({ name: 'accepted_at', type: 'datetime', precision: 3, nullable: true })
  acceptedAt!: Date | null;

  @VersionColumn()
  version!: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;

  @OneToMany(() => OrderItemEntity, (item) => item.order, { cascade: true })
  items!: OrderItemEntity[];
}