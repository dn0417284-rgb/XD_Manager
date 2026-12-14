import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('carts')
export class CartEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'customer_id', type: 'char', length: 36 })
  customerId!: string;

  @Column({ type: 'int', default: 1 })
  version!: number;
}
