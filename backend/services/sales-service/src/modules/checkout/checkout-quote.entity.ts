import { Column, Entity, PrimaryColumn } from 'typeorm';

export interface AddressSnapshot {
  recipient: string;
  phone: string;
  address_text: string;
}

export interface QuoteLineSnapshot {
  product_id: string;
  sku: string | null;
  name: string;
  unit: string | null;
  quantity: string;
  list_unit_price: string;
  sale_unit_price: string;
  is_promoted_item: boolean;
  product_discount: string;
  allocated_coupon_discount: string;
  line_payable: string;
}

/** Số tiền là chuỗi số nguyên (đồng), cùng kiểu với cột decimal(20,0). */
export interface TotalsSnapshot {
  goods_subtotal: string;
  product_discount_total: string;
  coupon_discount_total: string;
  shipping_fee: string;
  grand_total: string;
  coupon_code: string | null;
  lines: QuoteLineSnapshot[];
}

@Entity('checkout_quotes')
export class CheckoutQuoteEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'customer_id', type: 'char', length: 36 }) customerId!: string;
  @Column({ name: 'cart_hash', type: 'varchar', length: 64 }) cartHash!: string;
  @Column({ name: 'address_snapshot', type: 'json' }) addressSnapshot!: AddressSnapshot;
  @Column({ name: 'totals_snapshot', type: 'json' }) totalsSnapshot!: TotalsSnapshot;
  @Column({ name: 'coupon_id', type: 'char', length: 36, nullable: true }) couponId!: string | null;
  @Column({ name: 'shipping_quote_id', type: 'char', length: 36 }) shippingQuoteId!: string;
  @Column({ name: 'expires_at', type: 'datetime', precision: 3 }) expiresAt!: Date;
  @Column({ name: 'consumed_order_id', type: 'char', length: 36, nullable: true }) consumedOrderId!: string | null;
  @Column({ name: 'created_at', type: 'datetime', precision: 3, insert: false, update: false }) createdAt!: Date;
}
