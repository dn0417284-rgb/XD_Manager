import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryColumn,
} from "typeorm";
import { RoleEntity } from "../roles/role.entity";

@Entity({ name: "users" })
export class UserEntity {
  @PrimaryColumn({ name: "id", type: "char", length: 36 })
  id!: string;

  @Column({ name: "email", type: "varchar", length: 254, unique: true })
  email!: string;

  @Column({
    name: "password_hash",
    type: "varchar",
    length: 255,
    select: false,
  })
  passwordHash!: string;

  @Column({ name: "has_password", type: "boolean", default: true })
  hasPassword!: boolean;

  @Column({ name: "display_name", type: "varchar", length: 120 })
  displayName!: string;

  @Column({ type: "mediumtext", nullable: true, select: false })
  avatar!: string | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive!: boolean;

  @Column({ name: "auth_version", type: "int", unsigned: true, default: 1 })
  authVersion!: number;

  @Column({ name: "must_change_password", type: "boolean", default: false })
  mustChangePassword!: boolean;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;

  @ManyToMany(() => RoleEntity)
  @JoinTable({
    name: "user_roles",
    joinColumn: { name: "user_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "role_id", referencedColumnName: "id" },
  })
  roles!: RoleEntity[];
}
