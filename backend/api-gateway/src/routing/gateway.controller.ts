import {
  All,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { serviceFetch, serviceOrigin } from "../../../shared/service-http";

/** Một tuyến chuyển tiếp: so khớp pathname (đã bỏ tiền tố /api) và service đích. */
interface RouteEntry {
  readonly match: RegExp;
  readonly service: string;
  readonly port: number;
  /** Danh sách method được phép; bỏ trống nghĩa là mọi method. */
  readonly methods?: readonly string[];
  /**
   * true khi service đích phục vụ đúng đường dẫn công khai (giữ tiền tố /api),
   * ví dụ nhóm API v1 (`/api/v1/...`). Mặc định Gateway bỏ tiền tố /api trước khi
   * chuyển tiếp để khớp các controller legacy (`/api/suppliers` -> `/suppliers`).
   */
  readonly keepApiPrefix?: boolean;
}

/**
 * Bảng tuyến chuyển tiếp của Gateway.
 * - Nhóm đầu: giữ tương thích các màn hình bảng CRUD chung (chỉ GET).
 * - Nhóm sau: API v1 phục vụ giao diện quản trị Supply/Inventory (đủ GET/POST/PATCH/PUT/DELETE).
 */
const routes: RouteEntry[] = [
  // Catalog-service
  { match: /^\/(products|categories)$/, service: "catalog", port: 3002, methods: ["GET"] },
  // Inventory-service (legacy GET /stock)
  { match: /^\/stock$/, service: "inventory", port: 3003, methods: ["GET"] },
  // Sales-service
  { match: /^\/orders(?:\/[0-9a-f-]{36})?$/, service: "sales", port: 3004, methods: ["GET"] },
  { match: /^\/orders$/, service: "sales", port: 3004, methods: ["POST"] },
  // Shipping-service
  { match: /^\/(carriers|shipments)$/, service: "shipping", port: 3005, methods: ["GET"] },
  // Supply-service (legacy GET /suppliers, /receipts)
  { match: /^\/(suppliers|receipts)$/, service: "supply", port: 3006, methods: ["GET"] },
  // Reporting-service
  { match: /^\/sales-reports$/, service: "reporting", port: 3007, methods: ["GET"] },
  // Identity-service
  { match: /^\/roles$/, service: "identity", port: 3001, methods: ["GET"] },

  // --- API v1 cho giao diện quản trị ---
  // Các controller v1 của service được gắn đúng đường dẫn công khai /api/v1/... nên phải giữ tiền tố /api.
  // Nhà cung cấp & Phiếu nhập hàng → supply-service (3006).
  { match: /^\/v1\/suppliers(?:\/|$)/, service: "supply", port: 3006, keepApiPrefix: true },
  { match: /^\/v1\/receipts(?:\/|$)/, service: "supply", port: 3006, keepApiPrefix: true },
  // Tồn kho, biến động, tồn đầu kỳ, kiểm kê, giữ hàng → inventory-service (3003).
  { match: /^\/v1\/inventory(?:\/|$)/, service: "inventory", port: 3003, keepApiPrefix: true },
];

/** Header xác thực/vai trò được chuyển tiếp nguyên vẹn tới service nội bộ. */
const FORWARD_HEADERS = [
  "x-actor-id",
  "x-actor-role",
  "x-user-id",
  "x-user-role",
  "idempotency-key",
  "if-match",
] as const;

/** Các method có thể mang body JSON. */
const BODY_METHODS = ["POST", "PUT", "PATCH", "DELETE"];

@Controller("api")
export class GatewayController {
  @Get("health")
  health() {
    return { service: "api-gateway", status: "ok" };
  }

  /**
   * Chuyển tiếp request công khai tới service nội bộ tương ứng.
   * Query string và các header danh tính được giữ nguyên; endpoint /internal/v1/* bị chặn.
   */
  @All("{*path}")
  async forward(@Req() request: Request, @Res() response: Response) {
    const pathname = request.path.slice("/api".length);

    // Tuyệt đối không cho truy cập công khai các endpoint nội bộ qua Gateway.
    if (pathname === "/internal" || pathname.startsWith("/internal/")) {
      throw new ForbiddenException("Không được phép truy cập endpoint nội bộ qua Gateway.");
    }

    const route = routes.find(
      (entry) => (!entry.methods || entry.methods.includes(request.method)) && entry.match.test(pathname),
    );
    if (!route) {
      throw new NotFoundException("Endpoint không tồn tại.");
    }

    // Giữ nguyên query string (phân trang, bộ lọc, khoảng thời gian...).
    const queryIndex = request.originalUrl.indexOf("?");
    const search = queryIndex >= 0 ? request.originalUrl.slice(queryIndex) : "";
    // Nhóm API v1 giữ nguyên tiền tố /api (service phục vụ /api/v1/...); nhóm legacy bỏ tiền tố /api.
    const upstreamPath = route.keepApiPrefix ? `/api${pathname}` : pathname;
    const target = new URL(upstreamPath + search, serviceOrigin(route.service, route.port));

    const upstream = await serviceFetch(target, {
      method: request.method,
      headers: this.buildHeaders(request),
      body: BODY_METHODS.includes(request.method) ? JSON.stringify(request.body ?? {}) : undefined,
    });

    const body = await upstream.text();
    response
      .status(upstream.status)
      .type(upstream.headers.get("content-type") ?? "application/json")
      .send(body);
  }

  /** Gom các header cần chuyển tiếp (x-actor-*, idempotency-key, if-match...). */
  private buildHeaders(request: Request): Record<string, string> {
    const headers: Record<string, string> = { "content-type": "application/json" };
    for (const name of FORWARD_HEADERS) {
      const value = request.headers[name];
      if (typeof value === "string" && value.length > 0) {
        headers[name] = value;
      }
    }
    return headers;
  }
}
