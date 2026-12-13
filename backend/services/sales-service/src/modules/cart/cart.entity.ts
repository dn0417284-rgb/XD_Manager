import { Column, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('cart_items')
@Index('idx_cart_items_user', ['userId'])
export class CartItemEntity {
  @PrimaryColumn({ name: 'user_id', type: 'char', length: 36 })
  userId!: string;

  @PrimaryColumn({ name: 'product_id', type: 'varchar', length: 32 })
  productId!: string;

  @Column({ type: 'int' })
  quantity!: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;
}

export interface CartProduct {
  id: string;
  name: string;
  categoryId: string;
  category: string;
  unit: string;
  price: number;
  brand?: string;
  specification?: string;
  kind?: string;
}

export interface CartItem {
  product: CartProduct;
  quantity: number;
}
