import { Column, Entity, OneToMany, PrimaryColumn } from "typeorm";
import { ProductEntity } from "../products/products.entity";

@Entity("categories")
export class CategoryEntity {
  @PrimaryColumn({ name: "id", type: "varchar", length: 32 })
  id!: string;

  @Column({ name: "name", type: "varchar", length: 120 })
  name!: string;

  @OneToMany(() => ProductEntity, (product) => product.categoryEntity)
  products!: ProductEntity[];
}

export interface Category {
  id: string;
  name: string;
}

export function toCategory(entity: CategoryEntity): Category {
  return { id: entity.id, name: entity.name };
}
