import { Injectable, Logger } from "@nestjs/common";
import { signGatewayIdentity } from "../../../../../shared/gateway-assertion";
import { internalAuthHeaders } from "../../../../../shared/internal-auth";
import { serviceFetch, serviceOrigin } from "../../../../../shared/service-http";
import type { BalanceLite, OrderLite, ProductLite } from "./chatbot.types";

type Row = Record<string, unknown>;

function asNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

// Tập hợp lời gọi tới các dịch vụ nội bộ mà chatbot dùng làm "công cụ" (tool) để lấy dữ liệu thật.
@Injectable()
export class ChatbotTools {
  private readonly logger = new Logger(ChatbotTools.name);

  // Danh tính đọc nội bộ: chatbot là dịch vụ tin cậy, dùng vai trò OWNER để đọc catalog/inventory/reporting.
  private internalHeaders(): Record<string, string> {
    return {
      "content-type": "application/json",
      "x-gateway-assertion": signGatewayIdentity({
        userId: "chatbot-service",
        sessionId: "chatbot-read",
        roles: ["OWNER"],
      }),
      ...internalAuthHeaders(),
    };
  }

  private async getJson(
    path: string,
    service: string,
    port: number,
    timeoutMs = 8000,
  ): Promise<unknown | null> {
    try {
      const response = await serviceFetch(
        new URL(path, serviceOrigin(service, port)),
        { headers: this.internalHeaders() },
        timeoutMs,
      );
      if (!response.ok) {
        this.logger.warn(`${service} ${path} trả HTTP ${response.status}.`);
        return null;
      }
      return (await response.json()) as unknown;
    } catch (error) {
      this.logger.warn(`Không gọi được ${service} ${path}: ${String(error)}`);
      return null;
    }
  }

  private rows(payload: unknown): Row[] {
    if (Array.isArray(payload)) return payload as Row[];
    const data = (payload as { data?: unknown } | null)?.data;
    return Array.isArray(data) ? (data as Row[]) : [];
  }

  // Danh sách sản phẩm đang kinh doanh (kèm thông số, giá bán).
  async listProducts(): Promise<ProductLite[]> {
    return this.rows(await this.getJson("/products", "catalog", 3002)).map(toProduct);
  }

  // Tìm sản phẩm theo từ khóa (dùng API gợi ý sẵn có của catalog).
  async searchProducts(query: string): Promise<ProductLite[]> {
    const term = (query ?? "").trim();
    if (!term) return [];
    const payload = await this.getJson(
      `/products/suggest?q=${encodeURIComponent(term)}`,
      "catalog",
      3002,
    );
    return this.rows(payload).map(toProduct);
  }

  // Tồn kho hiện tại (chỉ OWNER/WAREHOUSE được phép).
  async inventoryBalances(): Promise<BalanceLite[]> {
    const payload = await this.getJson(
      "/api/v1/inventory/balances?page=1&pageSize=200",
      "inventory",
      3003,
    );
    return this.rows(payload).map((row) => ({
      productId: asString(row.productId),
      name: asString(row.name, asString(row.productId)),
      onHand: asNumber(row.onHand),
      available: asNumber(row.available),
      minStock: asNumber(row.minStock),
      lowStock: Boolean(row.lowStock),
    }));
  }

  // Top sản phẩm bán chạy (tổng hợp từ reporting).
  async topProducts(): Promise<Row[]> {
    const payload = await this.getJson("/sales-reports/products", "reporting", 3007, 15_000);
    return this.rows(payload);
  }

  // Doanh thu theo kỳ (tổng hợp từ reporting).
  async revenuePeriods(): Promise<Row[]> {
    return this.rows(
      await this.getJson("/sales-reports/revenue", "reporting", 3007, 15_000),
    );
  }

  // Gợi ý nhập hàng kèm danh sách hàng sắp hết (tổng hợp từ reporting).
  async restockRecommendations(): Promise<Row[] | null> {
    const payload = await this.getJson(
      "/sales-reports/restock-recommendations",
      "reporting",
      3007,
      15_000,
    );
    if (!payload) return null;
    const lowStock = (payload as { lowStock?: unknown }).lowStock;
    return Array.isArray(lowStock) ? (lowStock as Row[]) : [];
  }

  // Đơn hàng của chính khách hàng đang trò chuyện.
  async myOrders(userId: string): Promise<OrderLite[]> {
    const assertion = signGatewayIdentity({
      userId,
      sessionId: "chatbot-customer",
      roles: ["CUSTOMER"],
    });
    try {
      const response = await serviceFetch(
        new URL("/orders/me", serviceOrigin("sales", 3004)),
        {
          headers: {
            "content-type": "application/json",
            "x-gateway-assertion": assertion,
            "x-authenticated-user-id": userId,
            "x-authenticated-roles": "CUSTOMER",
            ...internalAuthHeaders(),
          },
        },
        8000,
      );
      if (!response.ok) return [];
      const rows = this.rows(await response.json());
      return rows.map((row) => ({
        id: asString(row.id),
        status: asString(row.status, "UNKNOWN"),
        total: asNumber(row.total),
        createdAt: asString(row.createdAt),
        itemCount: Array.isArray(row.items) ? row.items.length : undefined,
      }));
    } catch (error) {
      this.logger.warn(`Không đọc được đơn hàng: ${String(error)}`);
      return [];
    }
  }

  // Ghi nhận nhu cầu sản phẩm cửa hàng chưa kinh doanh vào product_demands.
  async recordDemand(keyword: string, userId: string | null): Promise<void> {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    try {
      const headers: Record<string, string> = {
        "content-type": "application/json",
        ...internalAuthHeaders(),
      };
      if (userId) headers["x-authenticated-user-id"] = userId;
      await serviceFetch(
        new URL("/product-demands", serviceOrigin("catalog", 3002)),
        { method: "POST", headers, body: JSON.stringify({ keyword: trimmed.slice(0, 255) }) },
        5000,
      );
    } catch (error) {
      this.logger.warn(`Không ghi được nhu cầu sản phẩm: ${String(error)}`);
    }
  }
}

function toProduct(row: Row): ProductLite {
  const category = row.category as { id?: unknown; name?: unknown } | undefined;
  return {
    id: asString(row.id),
    name: asString(row.name),
    unit: asString(row.unit),
    price: asNumber(row.price),
    brand: typeof row.brand === "string" ? row.brand : null,
    specification: typeof row.specification === "string" ? row.specification : null,
    category: category
      ? { id: asString(category.id), name: asString(category.name) }
      : null,
  };
}
