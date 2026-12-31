import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity("collections")
export class Collection {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ type: "varchar", length: 36 }) paymentId!: string;
  @Column({ type: "varchar", length: 36, nullable: true }) attemptId?:
    | string
    | null;
  @Column({ type: "varchar", length: 256, unique: true })
  transactionId!: string;
  @Column({ type: "int" }) amount!: number;
  @Column({ type: "varchar", length: 24 }) disposition!:
    | "APPLIED"
    | "LATE"
    | "DUPLICATE";
  @Column({ type: "varchar", length: 24 }) createdAt!: string;
}
