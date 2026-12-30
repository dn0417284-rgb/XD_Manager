import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { OtpService, type OtpDeliveryResult } from "./otp.service";

interface OtpSendDto {
  email: string;
  purpose: string;
}

interface OtpVerifyDto {
  email: string;
  purpose: string;
  code: string;
}

@Controller("v1/auth/otp")
export class OtpController {
  constructor(private readonly otp: OtpService) {}

  @Post("send")
  @HttpCode(HttpStatus.OK)
  async send(@Body() body: OtpSendDto): Promise<{ data: OtpDeliveryResult }> {
    return { data: await this.otp.send(body?.email, body?.purpose) };
  }

  // Xác thực mã OTP đã gửi.
  @Post("verify")
  @HttpCode(HttpStatus.OK)
  async verify(
    @Body() body: OtpVerifyDto,
  ): Promise<{ data: { verified: true; proof?: string } }> {
    const proof = await this.otp.verify(body?.email, body?.purpose, body?.code);
    return { data: { verified: true, proof } };
  }
}
