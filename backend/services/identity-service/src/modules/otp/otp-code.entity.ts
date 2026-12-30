import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from "typeorm";

// Mục đích của mã OTP: đăng ký, đăng nhập (two-factor) hoặc xác nhận đổi mật khẩu.
export const OTP_PURPOSES = ["REGISTER", "LOGIN", "CHANGE_PASSWORD"] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number] | "GOOGLE";

@Entity({ name: "otp_codes" })
@Index("idx_otp_email_purpose", ["email", "purpose"])
export class OtpCodeEntity {
  @PrimaryColumn({ name: "id", type: "char", length: 36 })
  id!: string;

  @Column({ name: "email", type: "varchar", length: 254 })
  email!: string;

  @Column({ name: "purpose", type: "varchar", length: 32 })
  purpose!: OtpPurpose;

  // Chỉ lưu hash SHA-256 của mã OTP, không lưu mã gốc.
  @Column({ name: "code_hash", type: "char", length: 64 })
  codeHash!: string;

  @Column({ name: "expires_at", type: "datetime", precision: 3 })
  expiresAt!: Date;

  @Column({ name: "consumed_at", type: "datetime", precision: 3, nullable: true })
  consumedAt!: Date | null;

  @Column({ name: "attempts", type: "int", unsigned: true, default: 0 })
  attempts!: number;

  @CreateDateColumn({ name: "created_at", type: "datetime", precision: 3 })
  createdAt!: Date;
}
