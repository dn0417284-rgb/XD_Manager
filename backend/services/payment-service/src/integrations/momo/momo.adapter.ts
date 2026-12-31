import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import { body } from "../../payment.validation";
import { PublicServiceUnavailableException } from "../../../../../shared/http-exception.filter";

import { environmentRelay, PaymentRelayService } from "./payment-relay.service";

class SandboxUnavailable extends Error {}

@Injectable()
export class MomoAdapter {
  private readonly defaults = environmentRelay();
  readonly mode = process.env.PAYMENT_PROVIDER ?? "mock";
  constructor(private readonly relay?: PaymentRelayService) {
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
    if (this.mode === "mock") {
      const params = new URLSearchParams({ orderId: salesOrderId, amount: String(amount), requestId });
      return { payUrl: `/momo-sandbox-gateway?${params}`, simulated: true };
    }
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
    const payloadWithSignature = {
      ...payload,
      autoCapture: true,
      lang: "vi",
      signature: this.sign(fields),
    };
    try {
      const result = await this.post("create", payloadWithSignature);
      // post validates the sandbox origin before accepting a create response.
      return { payUrl: result.payUrl as string, simulated: false };
    } catch (error) {
      if (!(error instanceof SandboxUnavailable)) throw error;
      const params = new URLSearchParams({ orderId: salesOrderId, amount: String(amount), requestId });
      return { payUrl: `/momo-sandbox-gateway?${params}`, simulated: true };
    }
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
  private async post(path: "create" | "query" | "refund", payload: Record<string, unknown>) {
    const target = `https://test-payment.momo.vn/v2/gateway/api/${path}`;
    const saved = path === "refund" ? undefined : await this.relay?.stored();
    if (path === "create" && saved && !saved.active) throw new SandboxUnavailable();
    const settings = saved ?? this.defaults;
    const proxy = path !== "refund" && settings.active ? settings.proxyUrl : undefined;
    const started = Date.now();
    let status: number | undefined;
    let data: Record<string, unknown> = {};
    let networkFailure = true;
    const logFailure = (error: unknown) => {
      const cause = error instanceof Error ? error.cause as NodeJS.ErrnoException | undefined : undefined;
      console.error("MoMo sandbox request failed", {
        path, via: proxy ? "proxy" : "direct", orderId: payload.orderId, requestId: payload.requestId,
        status, resultCode: data.resultCode,
        message: typeof data.message === "string" ? data.message.slice(0, 500) : undefined,
        elapsedMs: Date.now() - started,
        error: error instanceof Error ? error.name : "unknown",
        detail: cause?.message ?? (error instanceof Error ? error.message : undefined),
        code: cause?.code,
      });
    };
    try {
      const response = await fetch(
        proxy ?? target,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(proxy ? { url: target, payload } : payload),
          signal: AbortSignal.timeout(path === "create" ? 10_000 : 35_000),
          redirect: proxy ? "follow" : "error",
        },
      );
      status = response.status;
      const raw = await response.text();
      networkFailure = false;
      try {
        data = body(JSON.parse(raw));
      } catch {
        throw new Error("Invalid MoMo response (expected JSON)");
      }
      if (!response.ok || typeof data.resultCode !== "number" ||
          (path === "create" && (data.resultCode !== 0 ||
            typeof data.payUrl !== "string" || !data.payUrl.startsWith("https://test-payment.momo.vn/")))) {
        throw new Error("MoMo rejected request or returned an invalid response");
      }
      if (data.resultCode !== 0) logFailure(new Error("MoMo returned nonzero resultCode"));
      return data;
    } catch (error) {
      logFailure(error);
      const unavailable = (proxy && data.resultCode === undefined) || networkFailure || status === undefined || status >= 500 ||
        [403, 408, 429, 451].includes(status) ||
        (status < 300 && (data.resultCode === undefined || data.resultCode === 0)) ||
        [10, 11, 12, 98, 99].includes(Number(data.resultCode)) ||
        /maintenance|bảo trì|access denied|blocked|\bip\b/i.test(String(data.message));
      if (path === "create" && unavailable) throw new SandboxUnavailable();
      throw new PublicServiceUnavailableException(
        "Chưa xác định kết quả MoMo. Cần truy vấn lại, không tạo giao dịch thay thế ngay.",
      );
    }
  }
}
