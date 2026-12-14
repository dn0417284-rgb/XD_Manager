import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('coupon_customer_counters')
export class CouponCustomerCounterEntity {
  @PrimaryColumn({ name: 'coupon_id', type: 'char', length: 36 }) couponId!: string;
  @PrimaryColumn({ name: 'customer_id', type: 'char', length: 36 }) customerId!: string;
  @Column({ name: 'reserved_count', type: 'int', default: 0 }) reservedCount!: number;
  @Column({ name: 'committed_count', type: 'int', default: 0 }) committedCount!: number;
}
