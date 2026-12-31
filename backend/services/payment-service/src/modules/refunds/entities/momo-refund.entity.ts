import { Column, Entity, Index, PrimaryColumn } from "typeorm";

@Entity("momo_refunds")
@Index("idx_momo_refunds_payment", ["paymentId"])
export class MomoRefund {
  @PrimaryColumn({ type: "varchar", length: 36 }) id!: string;
  @Column({ type: "varchar", length: 200 }) orderId!: string;
  @Column({ type: "varchar", length: 36 }) paymentId!: string;
  @Column({ type: "varchar", length: 36 }) collectionId!: string;
  @Column({ type: "varchar", length: 50, unique: true }) refundOrderId!: string;
  @Column({ type: "varchar", length: 50, unique: true }) requestId!: string;
  @Column({ type: "varchar", length: 32 }) originalTransId!: string;
  @Column({ type: "varchar", length: 32, nullable: true }) refundTransId?: string | null;
  @Column({ type: "int" }) amount!: number;
  @Column({ type: "varchar", length: 500 }) description!: string;
  @Column({ type: "varchar", length: 24 }) status!: "PENDING" | "SUCCEEDED" | "FAILED" | "UNKNOWN";
  @Column({ type: "int", nullable: true }) resultCode?: number | null;
  @Column({ type: "varchar", length: 500, nullable: true }) message?: string | null;
  @Column({ type: "varchar", length: 24 }) createdAt!: string;
  @Column({ type: "varchar", length: 24 }) updatedAt!: string;
}
