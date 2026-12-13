import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('product_reviews')
@Index('uq_product_reviews_user_product', ['userId', 'productId'], { unique: true })
@Index('idx_product_reviews_product_created', ['productId', 'createdAt'])
export class ProductReviewEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: "product_id", type: "varchar", length: 32, charset: "utf8mb4", collation: "utf8mb4_0900_ai_ci" })
  productId!: string;

  @Column({ name: 'user_id', type: 'char', length: 36 })
  userId!: string;

  @Column({ type: 'tinyint' })
  rating!: number;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  comment!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}

export interface ProductReview {
  id: string;
  rating: number;
  comment: string | null;
  reviewer: string;
  createdAt: string;
}

export function toProductReview(entity: ProductReviewEntity): ProductReview {
  return {
    id: entity.id,
    rating: entity.rating,
    comment: entity.comment,
    reviewer: 'Khách đã mua hàng',
    createdAt: entity.createdAt.toISOString(),
  };
}
