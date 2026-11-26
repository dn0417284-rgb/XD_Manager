import { Column, CreateDateColumn, Entity, OneToMany, PrimaryColumn, UpdateDateColumn, VersionColumn } from 'typeorm';
import { CustomerAddressEntity } from '../addresses/customer-address.entity';

@Entity({ name: 'customers' })
export class CustomerEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  // Logical reference to Identity.users.id. Cross-schema foreign keys are intentionally omitted.
  @Column({ name: 'user_id', type: 'char', length: 36, unique: true })
  userId!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  phone!: string | null;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status!: string;

  @VersionColumn()
  version!: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 })
  updatedAt!: Date;

  @OneToMany(() => CustomerAddressEntity, (address) => address.customer)
  addresses!: CustomerAddressEntity[];
}
