import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("product_demands")
@Index("uq_product_demands_keyword", ["keyword"], { unique: true })
export class ProductDemandEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Column({
    name: "keyword",
    type: "varchar",
    length: 255,
    charset: "utf8mb4",
    collation: "utf8mb4_0900_ai_ci",
  })
  keyword!: string;

  @Column({ name: "search_count", type: "int", default: 1 })
  searchCount!: number;

  @Column({ name: "last_user_id", type: "char", length: 36, nullable: true })
  lastUserId!: string | null;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;
}

export interface ProductDemand {
  id: string;
  keyword: string;
  searchCount: number;
  lastRequestedAt: string;
  createdAt: string;
}

export function toProductDemand(entity: ProductDemandEntity): ProductDemand {
  return {
    id: entity.id,
    keyword: entity.keyword,
    searchCount: entity.searchCount,
    lastRequestedAt: entity.updatedAt.toISOString(),
    createdAt: entity.createdAt.toISOString(),
  };
}
