import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('coupon_usages')
export class CouponUsageEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'coupon_id', type: 'char', length: 36 }) couponId!: string;
  @Column({ name: 'customer_id', type: 'char', length: 36 }) customerId!: string;
  @Column({ name: 'order_id', type: 'char', length: 36 }) orderId!: string;
  @Column({ name: 'discount_amount', type: 'decimal', precision: 20, scale: 0 }) discountAmount!: string;
  @Column({ type: 'varchar', length: 20 }) status!: 'RESERVED' | 'COMMITTED' | 'RELEASED';
  @Column({ name: 'committed_at', type: 'datetime', precision: 3, nullable: true }) committedAt!: Date | null;
  @Column({ name: 'released_at', type: 'datetime', precision: 3, nullable: true }) releasedAt!: Date | null;
}
