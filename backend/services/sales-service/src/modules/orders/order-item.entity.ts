import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { OrderEntity } from './orders.entity';

@Entity({ name: 'order_items' })
export class OrderItemEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'order_id', type: 'char', length: 36 })
  orderId!: string;

  @Column({ name: 'product_id', type: 'char', length: 36 })
  productId!: string;

  @Column({ name: 'sku_snapshot', type: 'varchar', length: 64 })
  skuSnapshot!: string;

  @Column({ name: 'name_snapshot', type: 'varchar', length: 255 })
  nameSnapshot!: string;

  @Column({ name: 'unit_snapshot', type: 'varchar', length: 50 })
  unitSnapshot!: string;

  @Column({ type: 'decimal', precision: 18, scale: 3 })
  quantity!: string;

  @Column({ name: 'list_unit_price', type: 'decimal', precision: 20, scale: 0 })
  listUnitPrice!: string;

  @Column({ name: 'sale_unit_price', type: 'decimal', precision: 20, scale: 0 })
  saleUnitPrice!: string;

  @Column({ name: 'is_promoted_item', type: 'boolean', default: false })
  isPromotedItem!: boolean;

  @Column({ name: 'product_discount', type: 'decimal', precision: 20, scale: 0, default: '0' })
  productDiscount!: string;

  @Column({ name: 'allocated_coupon_discount', type: 'decimal', precision: 20, scale: 0, default: '0' })
  allocatedCouponDiscount!: string;

  @Column({ name: 'line_payable', type: 'decimal', precision: 20, scale: 0 })
  linePayable!: string;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @ManyToOne(() => OrderEntity, (order) => order.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order!: OrderEntity;
}
