import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
  VersionColumn,
} from "typeorm";
import { CustomerEntity } from "../profiles/customer.entity";

@Entity({ name: "customer_addresses" })
@Index("idx_customer_addresses_customer", ["customerId"])
export class CustomerAddressEntity {
  @PrimaryColumn({ type: "char", length: 36 })
  id!: string;

  @Column({ name: "customer_id", type: "char", length: 36 })
  customerId!: string;

  @ManyToOne(() => CustomerEntity, (customer) => customer.addresses, {
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "customer_id", referencedColumnName: "id" })
  customer!: CustomerEntity;

  @Column({ type: "varchar", length: 120 })
  recipient!: string;

  @Column({ type: "varchar", length: 32 })
  phone!: string;

  @Column({ name: "address_text", type: "text" })
  addressText!: string;

  @Column({ name: "provider_address_codes", type: "json", nullable: true })
  providerAddressCodes!: Record<string, unknown> | null;

  @Column({ name: "is_default", type: "boolean", default: false })
  isDefault!: boolean;

  @VersionColumn()
  version!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "datetime", precision: 3 })
  updatedAt!: Date;

  @DeleteDateColumn({
    name: "deleted_at",
    type: "datetime",
    precision: 3,
    nullable: true,
  })
  deletedAt!: Date | null;
}
