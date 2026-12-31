import { BadGatewayException, Injectable } from "@nestjs/common";
import {
  serviceFetch,
  serviceOrigin,
} from "../../../../../shared/service-http";
import type { SalesReport } from "./sales-reports.entity";

@Injectable()
export class SalesReportsService {
  async summary(): Promise<SalesReport> {
    const internalSecret = process.env.INTERNAL_SHARED_SECRET;
    if (!internalSecret || internalSecret.length < 32) {
      throw new BadGatewayException(
        "Reporting chưa được cấu hình xác thực để đọc dữ liệu Sales.",
      );
    }
    const response = await serviceFetch(
      new URL("/orders", serviceOrigin("sales", 3004)),
      {
        headers: { "x-internal-secret": internalSecret },
      },
    );
    if (!response.ok)
      throw new BadGatewayException("Không lấy được dữ liệu đơn hàng.");
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new BadGatewayException(
        "Sales trả về dữ liệu đơn hàng không hợp lệ.",
      );
    }
    if (!Array.isArray(payload))
      throw new BadGatewayException(
        "Sales trả về dữ liệu đơn hàng không hợp lệ.",
      );
    const orders = payload as { total?: unknown; status?: unknown }[];
    const activeOrders = orders.filter(
      (order) => order?.status !== "cancelled",
    );
    const totals = activeOrders.map((order) => order?.total);
    if (
      totals.some(
        (total) =>
          typeof total !== "number" ||
          !Number.isSafeInteger(total) ||
          total < 0,
      )
    ) {
      throw new BadGatewayException(
        "Sales trả về tổng tiền đơn hàng không hợp lệ.",
      );
    }
    const orderTotal = (totals as number[]).reduce(
      (sum, total) => sum + total,
      0,
    );
    if (!Number.isSafeInteger(orderTotal))
      throw new BadGatewayException("Tổng doanh thu vượt giới hạn hỗ trợ.");
    return {
      orderCount: activeOrders.length,
      orderTotal,
    };
  }
}
