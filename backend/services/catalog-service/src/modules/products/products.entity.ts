import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { CategoryEntity } from "../categories/categories.entity";

@Entity("products")
export class ProductEntity {
  @PrimaryColumn({ name: "id", type: "varchar", length: 32 })
  id!: string;

  @Column({ name: "name", type: "varchar", length: 255 })
  name!: string;

  @Column({ name: "category_id", type: "varchar", length: 32 })
  categoryId!: string;

  @Column({ name: "unit", type: "varchar", length: 32 })
  unit!: string;

  @Column({ name: "price", type: "decimal", precision: 15, scale: 0 })
  price!: string;

  @Column({ name: "brand", type: "varchar", length: 120, nullable: true })
  brand!: string | null;

  @Column({
    name: "specification",
    type: "varchar",
    length: 500,
    nullable: true,
  })
  specification!: string | null;

  @ManyToOne(() => CategoryEntity, (category) => category.products, {
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "category_id" })
  categoryEntity!: CategoryEntity;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  category: string;
  unit: string;
  price: number;
  brand?: string;
  specification?: string;
  kind?: "sand" | "brick" | "stone" | "cement" | "steel" | "tile" | "paint" | "pipe" | "coil";
}

export function toProduct(entity: ProductEntity): Product {
  const categoryKind = ["sand", "brick", "stone", "cement", "steel", "tile", "paint", "pipe"].includes(
    entity.categoryId,
  )
    ? (entity.categoryId as Product["kind"])
    : undefined;
  return {
    id: entity.id,
    name: entity.name,
    categoryId: entity.categoryId,
    category: entity.categoryEntity.name,
    unit: entity.unit,
    price: Number(entity.price),
    ...(entity.brand ? { brand: entity.brand } : {}),
    ...(entity.specification ? { specification: entity.specification } : {}),
    ...(categoryKind ? { kind: categoryKind === "steel" && entity.name.includes("cuộn") ? "coil" : categoryKind } : {}),
  };
}
