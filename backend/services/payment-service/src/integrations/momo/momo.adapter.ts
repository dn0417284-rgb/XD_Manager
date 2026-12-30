import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { body } from "../../payment.validation";
import { PublicServiceUnavailableException } from "../../../../../shared/http-exception.filter";

@Injectable()
export class MomoAdapter {
  readonly mode = process.env.PAYMENT_PROVIDER ?? "mock";
  constructor() {
    if (!["mock", "momo-sandbox"].includes(this.mode))
      throw new Error("PAYMENT_PROVIDER must be mock or momo-sandbox.");
    if (this.mode === "momo-sandbox") {
      for (const key of [
        "MOMO_PARTNER_CODE",
        "MOMO_ACCESS_KEY",
        "MOMO_SECRET_KEY",
        "MOMO_IPN_URL",
        "MOMO_REDIRECT_URL",
      ]) {
        if (!process.env[key]) throw new Error(`Missing ${key}`);
      }
      for (const key of ["MOMO_IPN_URL", "MOMO_REDIRECT_URL"]) {
        if (new URL(process.env[key]!).protocol !== "https:")
          throw new Error(`${key} must use HTTPS.`);
      }
    }
  }
  private sign(fields: Record<string, unknown>) {
    const raw = Object.keys(fields)
      .sort()
      .map((key) => `${key}=${fields[key]}`)
      .join("&");
    return createHmac("sha256", process.env.MOMO_SECRET_KEY ?? "")
      .update(raw)
      .digest("hex");
  }
  async create(
    orderId: string,
    requestId: string,
    amount: number,
    salesOrderId: string,
  ) {
    if (this.mode === "mock") return { payUrl: undefined, simulated: true };
    if (
      !Number.isSafeInteger(amount) ||
      amount < 1_000 ||
      amount > 50_000_000
    ) {
      throw new BadRequestException(
        "MoMo sandbox hỗ trợ thanh toán từ 1.000 đến 50.000.000 VND mỗi giao dịch.",
      );
    }
    const redirectUrl = new URL(process.env.MOMO_REDIRECT_URL!);
    redirectUrl.searchParams.set("salesOrderId", salesOrderId);
    const fields = {
      accessKey: process.env.MOMO_ACCESS_KEY!,
      amount,
      extraData: "",
      ipnUrl: process.env.MOMO_IPN_URL!,
      orderId,
      orderInfo: `Thanh toan ${orderId}`,
      partnerCode: process.env.MOMO_PARTNER_CODE!,
      redirectUrl: redirectUrl.toString(),
      requestId,
      requestType: "payWithCC",
    };
    const { accessKey: _accessKey, ...payload } = fields;
    const result = await this.post("create", {
      ...payload,
      autoCapture: true,
      lang: "vi",
      signature: this.sign(fields),
    });
    if (
      result.resultCode !== 0 ||
      typeof result.payUrl !== "string" ||
      !result.payUrl.startsWith("https://test-payment.momo.vn/")
    ) {
      console.error("MoMo create rejected", {
        orderId, requestId, salesOrderId, resultCode: result.resultCode,
        hasPayUrl: typeof result.payUrl === "string",
      });
      throw new PublicServiceUnavailableException("MoMo chưa cấp URL thanh toán sandbox.");
    }
    return { payUrl: result.payUrl, simulated: false };
  }
  async query(orderId: string, requestId: string) {
    if (this.mode === "mock")
      throw new BadGatewayException("Mock dùng endpoint simulate.");
    const fields = {
      accessKey: process.env.MOMO_ACCESS_KEY!,
      orderId,
      partnerCode: process.env.MOMO_PARTNER_CODE!,
      requestId,
    };
    return this.post("query", {
      orderId,
      requestId,
      partnerCode: fields.partnerCode,
      lang: "vi",
      signature: this.sign(fields),
    });
  }
  async refund(input: {
    orderId: string;
    requestId: string;
    amount: number;
    transId: number;
    description: string;
  }) {
    if (this.mode !== "momo-sandbox")
      throw new BadGatewayException("Hoàn tiền MoMo chỉ khả dụng ở chế độ momo-sandbox.");
    const fields = {
      accessKey: process.env.MOMO_ACCESS_KEY!,
      amount: input.amount,
      description: input.description,
      orderId: input.orderId,
      partnerCode: process.env.MOMO_PARTNER_CODE!,
      requestId: input.requestId,
      transId: input.transId,
    };
    const { accessKey: _accessKey, ...payload } = fields;
    return this.post("refund", {
      ...payload,
      lang: "vi",
      signature: this.sign(fields),
    });
  }
  verify(input: unknown) {
    if (this.mode !== "momo-sandbox")
      throw new UnauthorizedException("IPN chỉ mở khi dùng momo-sandbox.");
    const data = body(input);
    const fields: Record<string, unknown> = {
      accessKey: process.env.MOMO_ACCESS_KEY!,
    };
    for (const key of [
      "amount",
      "extraData",
      "message",
      "orderId",
      "orderInfo",
      "orderType",
      "partnerCode",
      "payType",
      "requestId",
      "responseTime",
      "resultCode",
      "transId",
    ]) {
      if (typeof data[key] !== "string" && typeof data[key] !== "number")
        throw new UnauthorizedException("IPN thiếu trường chữ ký.");
      fields[key] = data[key];
    }
    const expected = this.sign(fields);
    if (
      typeof data.signature !== "string" ||
      !/^[a-f0-9]{64}$/i.test(data.signature) ||
      !timingSafeEqual(
        Buffer.from(expected, "hex"),
        Buffer.from(data.signature, "hex"),
      ) ||
      data.partnerCode !== process.env.MOMO_PARTNER_CODE
    )
      throw new UnauthorizedException("Chữ ký hoặc partnerCode không hợp lệ.");
    return data;
  }
  private async post(path: string, payload: Record<string, unknown>) {
    const started = Date.now();
    let status: number | undefined;
    let resultCode: number | undefined;
    try {
      const response = await fetch(
        `https://test-payment.momo.vn/v2/gateway/api/${path}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(35_000),
          redirect: "error",
        },
      );
      status = response.status;
      const data = body(await response.json());
      if (typeof data.resultCode === "number") resultCode = data.resultCode;
      if (!response.ok) throw new Error("Provider HTTP error");
      return data;
    } catch (error) {
      const cause = error instanceof Error ? error.cause as NodeJS.ErrnoException | undefined : undefined;
      console.error("MoMo sandbox request failed", {
        path, orderId: payload.orderId, requestId: payload.requestId,
        status, resultCode, elapsedMs: Date.now() - started,
        error: error instanceof Error ? error.name : "unknown", code: cause?.code,
      });
      throw new PublicServiceUnavailableException(
        "Chưa xác định kết quả MoMo. Cần truy vấn lại, không tạo giao dịch thay thế ngay.",
      );
    }
  }
}
