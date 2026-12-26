import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { IsNull, Repository } from "typeorm";
import {
  OTP_PURPOSES,
  OtpCodeEntity,
  type OtpPurpose,
} from "./otp-code.entity";
import { sendSmtpMail, smtpSettings } from "./smtp-mailer";

const OTP_TTL_SECONDS = 300;
const MAX_ATTEMPTS = 5;

export interface OtpDeliveryResult {
  email: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
  delivery: "EMAIL" | "DEMO";
  // Chỉ trả về ở chế độ demo (chưa cấu hình SMTP) để giảng viên/nhóm test ngay.
  devOtp?: string;
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger("OtpService");

  constructor(
    @InjectRepository(OtpCodeEntity)
    private readonly codes: Repository<OtpCodeEntity>,
  ) {}

  // Sinh mã OTP 6 số, lưu hash rồi gửi qua SMTP nếu có cấu hình (nếu không thì in ra log và trả devOtp).
  async send(
    emailValue: unknown,
    purposeValue: unknown,
  ): Promise<OtpDeliveryResult> {
    const email = this.email(emailValue);
    const purpose = this.purpose(purposeValue);
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");

    await this.codes.update(
      { email, purpose, consumedAt: IsNull() },
      { consumedAt: new Date() },
    );
    await this.codes.save(
      this.codes.create({
        id: randomUUID(),
        email,
        purpose,
        codeHash: this.hash(code),
        expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
        consumedAt: null,
        attempts: 0,
        createdAt: new Date(),
      }),
    );

    const settings = smtpSettings();
    if (settings) {
      try {
        await sendSmtpMail(
          settings,
          email,
          "Mã xác thực XD Manager",
          this.mailBody(code),
        );
        return {
          email,
          purpose,
          expiresInSeconds: OTP_TTL_SECONDS,
          delivery: "EMAIL",
        };
      } catch (error) {
        this.logger.warn(
          `Gửi OTP qua SMTP thất bại (${(error as Error).message}); chuyển sang chế độ demo.`,
        );
      }
    }

    this.logger.log(
      `[OTP DEMO] email=${email} purpose=${purpose} code=${code} (hết hạn sau ${OTP_TTL_SECONDS}s)`,
    );
    return {
      email,
      purpose,
      expiresInSeconds: OTP_TTL_SECONDS,
      delivery: "DEMO",
      devOtp: code,
    };
  }

  // Xác thực mã OTP; đánh dấu đã dùng khi thành công và tăng số lần thử khi sai.
  async verify(
    emailValue: unknown,
    purposeValue: unknown,
    codeValue: unknown,
  ): Promise<void> {
    const email = this.email(emailValue);
    const purpose = this.purpose(purposeValue);
    const code = this.code(codeValue);
    const record = await this.codes.findOne({
      where: { email, purpose, consumedAt: IsNull() },
      order: { createdAt: "DESC" },
    });
    if (!record)
      throw new BadRequestException(
        "Chưa có mã OTP hợp lệ cho email này. Hãy yêu cầu gửi lại mã.",
      );
    if (record.expiresAt <= new Date()) {
      record.consumedAt = new Date();
      await this.codes.save(record);
      throw new BadRequestException("Mã OTP đã hết hạn. Hãy yêu cầu mã mới.");
    }
    if (record.attempts >= MAX_ATTEMPTS) {
      record.consumedAt = new Date();
      await this.codes.save(record);
      throw new BadRequestException(
        "Mã OTP đã bị khoá do nhập sai quá nhiều lần. Hãy yêu cầu mã mới.",
      );
    }
    if (record.codeHash !== this.hash(code)) {
      record.attempts += 1;
      await this.codes.save(record);
      throw new BadRequestException("Mã OTP không đúng.");
    }
    record.consumedAt = new Date();
    await this.codes.save(record);
  }

  private hash(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

  private mailBody(code: string): string {
    return [
      "XD Manager - Xác thực hai lớp",
      "",
      `Mã OTP của bạn là: ${code}`,
      `Mã có hiệu lực trong ${Math.round(OTP_TTL_SECONDS / 60)} phút.`,
      "Nếu bạn không yêu cầu mã này, hãy bỏ qua email.",
    ].join("\n");
  }

  private email(value: unknown): string {
    if (typeof value !== "string")
      throw new BadRequestException("Email không hợp lệ.");
    const email = value.trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new BadRequestException("Email không hợp lệ.");
    return email;
  }

  private purpose(value: unknown): OtpPurpose {
    if (
      typeof value !== "string" ||
      !OTP_PURPOSES.includes(value.trim().toUpperCase() as OtpPurpose)
    ) {
      throw new BadRequestException(
        "Mục đích xác thực OTP không hợp lệ (REGISTER, LOGIN, CHANGE_PASSWORD).",
      );
    }
    return value.trim().toUpperCase() as OtpPurpose;
  }

  private code(value: unknown): string {
    if (typeof value !== "string" || !/^\d{6}$/.test(value.trim()))
      throw new BadRequestException("Mã OTP phải gồm 6 chữ số.");
    return value.trim();
  }
}
