import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity("payments")
export class Payment {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ type: "varchar", length: 200, unique: true }) orderId!: string;
  @Column({ type: "varchar", length: 200 }) customerId!: string;
  @Column({ type: "int" }) amount!: number;
  @Column({ type: "varchar", length: 16 }) method!: "MOMO" | "COD";
  @Column({ type: "varchar", length: 24 }) status!:
    | "PENDING"
    | "PAID"
    | "EXPIRED"
    | "CANCELLED"
    | "REFUNDED";
  @Column({ type: "varchar", length: 24 }) expiresAt!: string;
  @Column({ type: "varchar", length: 24 }) createdAt!: string;
}
