import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";

@Injectable()
export class GhnAdapter {
  async track(trackingCode: string) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(trackingCode))
      throw new BadRequestException(
        "Mã vận đơn không hợp lệ (1–64 ký tự chữ, số, gạch ngang hoặc gạch dưới).",
      );
    const token = process.env.GHN_TOKEN,
      shopId = process.env.GHN_SHOP_ID;
    const environment = process.env.GHN_ENVIRONMENT ?? "staging";
    if (
      !token ||
      !shopId ||
      !/^[1-9]\d*$/.test(shopId) ||
      !["staging", "production"].includes(environment)
    )
      throw new ServiceUnavailableException(
        "Chưa cấu hình GHN_TOKEN, GHN_SHOP_ID hoặc GHN_ENVIRONMENT hợp lệ.",
      );
    const origin =
      environment === "production"
        ? "https://online-gateway.ghn.vn"
        : "https://dev-online-gateway.ghn.vn";
    const url = new URL("/shiip/public-api/v2/shipping-order/detail", origin);
    url.searchParams.set("order_code", trackingCode);
    let response: Response, payload: unknown;
    try {
      response = await fetch(url, {
        headers: { Token: token, ShopId: shopId },
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
      });
      payload = await response.json();
    } catch (error) {
      if (
        error instanceof Error &&
        ["TimeoutError", "AbortError"].includes(error.name)
      )
        throw new GatewayTimeoutException("GHN phản hồi quá thời gian.");
      throw new BadGatewayException("Không thể lấy dữ liệu từ GHN.");
    }
    const body = payload as {
      code?: unknown;
      message?: unknown;
      data?: Record<string, unknown>;
    } | null;
    if (!body || typeof body !== "object")
      throw new BadGatewayException("Dữ liệu GHN không hợp lệ.");
    if (
      response.status === 400 &&
      typeof body.message === "string" &&
      /đơn hàng không tồn tại|order not found/i.test(body.message)
    )
      throw new NotFoundException(
        "Không tìm thấy mã vận đơn trong tài khoản GHN.",
      );
    if (!response.ok || body.code !== 200)
      throw new BadGatewayException(
        "GHN từ chối tra cứu hoặc đang gặp lỗi. Kiểm tra quyền tài khoản và mã vận đơn.",
      );
    const data = body.data;
    if (
      !data ||
      data.order_code !== trackingCode ||
      typeof data.status !== "string" ||
      !data.status
    )
      throw new BadGatewayException(
        "Kết quả GHN không khớp mã vận đơn hoặc thiếu trạng thái.",
      );
    const date = (value: unknown) =>
      typeof value === "string" && Number.isFinite(Date.parse(value))
        ? value
        : null;
    return {
      provider: "GHN",
      trackingCode,
      status: data.status,
      expectedDeliveryAt: date(data.leadtime),
      providerUpdatedAt: date(data.updated_date),
      fetchedAt: new Date().toISOString(),
    };
  }
}
