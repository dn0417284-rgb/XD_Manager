import { BadRequestException, Injectable, Logger, HttpException, HttpStatus } from "@nestjs/common";
import { PublicServiceUnavailableException } from "../../../../../shared/http-exception.filter";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { EntityManager, LessThan, MoreThan, IsNull, Repository } from "typeorm";
import {
  OTP_PURPOSES,
  OtpCodeEntity,
  type OtpPurpose,
} from "./otp-code.entity";
import { smtpTransport } from "./smtp-mailer";

const OTP_TTL_SECONDS = 300;
const MAX_ATTEMPTS = 5;

export interface OtpDeliveryResult {
  email: string;
  purpose: OtpPurpose;
  expiresInSeconds: number;
  delivery: "EMAIL";
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  constructor(
    @InjectRepository(OtpCodeEntity)
    private readonly codes: Repository<OtpCodeEntity>,
  ) {}

  async send(
    emailValue: unknown,
    purposeValue: unknown,
    googleSubject?: string,
  ): Promise<OtpDeliveryResult> {
    const email = this.email(emailValue);
    const purpose = googleSubject ? "GOOGLE" : this.purpose(purposeValue);
    const transport = smtpTransport();
    if (!transport) {
      this.logger.error("Configure a valid GOOGLE_SCRIPT_MAIL_URL or a sender with Resend or SMTP for OTP");
      throw new PublicServiceUnavailableException("Chưa cấu hình dịch vụ gửi email OTP.");
    }
    if (await this.codes.existsBy({
      email, purpose, createdAt: MoreThan(new Date(Date.now() - 60_000)),
    })) throw new HttpException("Vui lòng đợi 60 giây trước khi gửi lại mã.", HttpStatus.TOO_MANY_REQUESTS);
    const id = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");

    await this.codes.update(
      { email, purpose, consumedAt: IsNull() },
      { consumedAt: new Date() },
    );
    await this.codes.save(
      this.codes.create({
        id,
        email,
        purpose,
        codeHash: this.hash(googleSubject ? googleSubject + ":" + code : code),
        expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000),
        consumedAt: null,
        attempts: 0,
        createdAt: new Date(),
      }),
    );

    try {
      await transport.sendMail({
        to: email,
        subject: "Mã xác thực XD Manager",
        ...this.mailBody(email, purpose, code),
      });
    } catch (error) {
      this.logger.error(`OTP delivery failed purpose=${purpose} id=${id} error=${error instanceof Error ? error.name : "unknown"}`);
      try {
        await this.codes.delete({ id });
      } catch {
        this.logger.error(`OTP cleanup failed id=${id}`);
      }
      throw new PublicServiceUnavailableException("Dịch vụ email không gửi được mã OTP. Vui lòng thử lại sau.");
    }
    return { email, purpose, expiresInSeconds: OTP_TTL_SECONDS, delivery: "EMAIL" };
  }

  async verify(
    emailValue: unknown,
    purposeValue: unknown,
    codeValue: unknown,
    googleSubject?: string,
  ): Promise<string | undefined> {
    const email = this.email(emailValue);
    const purpose = googleSubject ? "GOOGLE" : this.purpose(purposeValue);
    const code = this.code(codeValue);
    const record = await this.codes.findOne({
      where: { email, purpose, consumedAt: IsNull() },
      order: { createdAt: "DESC" },
    });
    if (!record)
      throw new BadRequestException(
        "Chưa có mã OTP hợp lệ cho email này. Hãy yêu cầu gửi lại mã.",
      );
    if (record.expiresAt <= new Date())
      throw new BadRequestException("Mã OTP đã hết hạn. Hãy yêu cầu mã mới.");
    if (record.attempts >= MAX_ATTEMPTS)
      throw new BadRequestException("Mã OTP đã bị khoá. Hãy yêu cầu mã mới.");

    const active = {
      id: record.id, codeHash: record.codeHash, consumedAt: IsNull(),
      attempts: LessThan(MAX_ATTEMPTS), expiresAt: MoreThan(new Date()),
    };
    if (record.codeHash !== this.hash(googleSubject ? googleSubject + ":" + code : code)) {
      await this.codes.increment(active, "attempts", 1);
      throw new BadRequestException("Mã OTP không đúng.");
    }
    // Đổi mã đăng ký thành bằng chứng dùng một lần, giữ nguyên hạn của mã.
    const proof = purpose === "REGISTER" ? randomUUID() : undefined;
    const result = await this.codes.update(active, proof
      ? { codeHash: this.hash([email, code, proof].join(":")) }
      : { consumedAt: new Date() });
    if (!result.affected) throw new BadRequestException("Mã OTP không còn hiệu lực.");
    return proof;
  }

  async consumeRegistration(manager: EntityManager, email: string, otp: unknown, proof: unknown) {
    if (typeof proof !== "string" || proof.length !== 36)
      throw new BadRequestException("Vui lòng xác nhận email trước khi đăng ký.");
    const result = await manager.getRepository(OtpCodeEntity).update({
      email, purpose: "REGISTER", consumedAt: IsNull(), expiresAt: MoreThan(new Date()),
      codeHash: this.hash([email, this.code(otp), proof].join(":")),
    }, { consumedAt: new Date() });
    if (!result.affected)
      throw new BadRequestException("Mã OTP không còn hiệu lực. Hãy xác thực lại email.");
  }

  private hash(code: string): string {
    return createHash("sha256").update(code).digest("hex");
  }

  private mailBody(email: string, purpose: OtpPurpose, code: string) {
    const action = {
      REGISTER: "hoàn tất đăng ký tài khoản",
      GOOGLE: "xác nhận lần đăng nhập đầu tiên bằng Google",
      LOGIN: "xác nhận đăng nhập",
      CHANGE_PASSWORD: "xác nhận thay đổi mật khẩu",
    }[purpose];
    const recipient = email.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const instructions = `Nhập mã dưới đây để ${action} tại XD Manager.`;
    const expiry = `Mã có hiệu lực trong ${OTP_TTL_SECONDS / 60} phút và chỉ sử dụng một lần.`;
    const warning = "Không chia sẻ mã này với bất kỳ ai. Nếu bạn không yêu cầu mã, hãy bỏ qua email này.";
    const text = [
      "XD Manager", `Xin chào ${email},`, instructions, `Mã OTP của bạn là: ${code}`, expiry, warning,
    ].join("\n\n");
    const html = `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#09090b;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#09090b">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#111113"
    style="max-width:520px;background:#111113;border:1px solid #27272a;border-radius:12px;color:#e4e4e7">
    <tr><td style="padding:28px 24px 20px;font-size:24px;font-weight:700;color:#fb923c">
      XD Manager
    </td></tr>
    <tr><td style="padding:0 24px;font-size:16px;line-height:1.6;word-break:break-word">
      <p style="margin:0 0 8px">Xin chào <strong>${recipient}</strong>,</p>
      <p style="margin:0;color:#e4e4e7">${instructions}</p>
    </td></tr>
    <tr><td style="padding:22px 18px 16px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#18181b"
        style="background:#18181b;border:1px solid #27272a;border-radius:12px">
        <tr><td align="center" style="padding:18px 0 18px 10px;font-family:monospace;font-size:32px;line-height:42px;font-weight:700;letter-spacing: 10px;color:#fb923c;white-space:nowrap">${code}</td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:0 24px 22px;color:#e4e4e7;font-size:14px;line-height:1.5">${expiry}</td></tr>
    <tr><td style="border-top:1px solid #27272a;padding:18px 24px 24px;font-size:13px;line-height:1.6;color:#e4e4e7">${warning}</td></tr>
  </table>
</td></tr></table>
</body></html>`;
    return { text, html };
  }

  private email(value: unknown): string {
    if (typeof value !== "string")
      throw new BadRequestException("Email không hợp lệ.");
    const email = value.trim().toLowerCase();
    if (/[<>,;:]/.test(email) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new BadRequestException("Email không hợp lệ.");
    return email;
  }

  private purpose(value: unknown): OtpPurpose {
    if (
      typeof value !== "string" ||
      !OTP_PURPOSES.some(purpose => purpose === value.trim().toUpperCase())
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
