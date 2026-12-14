import { Column, Entity, PrimaryColumn } from 'typeorm';

export type CouponType = 'PERCENT' | 'FIXED';
export type CouponStatus = 'ACTIVE' | 'INACTIVE';

@Entity('coupons')
export class CouponEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'normalized_code', type: 'varchar', length: 50 }) normalizedCode!: string;
  @Column({ type: 'varchar', length: 255 }) name!: string;
  @Column({ type: 'varchar', length: 20 }) type!: CouponType;
  @Column({ type: 'decimal', precision: 20, scale: 0 }) value!: string;
  @Column({ name: 'max_discount', type: 'decimal', precision: 20, scale: 0, nullable: true }) maxDiscount!: string | null;
  @Column({ name: 'min_eligible_subtotal', type: 'decimal', precision: 20, scale: 0 }) minEligibleSubtotal!: string;
  @Column({ name: 'starts_at', type: 'datetime', precision: 3 }) startsAt!: Date;
  @Column({ name: 'ends_at', type: 'datetime', precision: 3 }) endsAt!: Date;
  @Column({ name: 'total_limit', type: 'int', nullable: true }) totalLimit!: number | null;
  @Column({ name: 'per_customer_limit', type: 'int' }) perCustomerLimit!: number;
  @Column({ name: 'reserved_count', type: 'int', default: 0 }) reservedCount!: number;
  @Column({ name: 'committed_count', type: 'int', default: 0 }) committedCount!: number;
  @Column({ type: 'varchar', length: 20 }) status!: CouponStatus;
  @Column({ type: 'int', default: 1 }) version!: number;
  @Column({ name: 'created_by', type: 'char', length: 36 }) createdBy!: string;
}
