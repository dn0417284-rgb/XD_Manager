import { internalAuthHeaders } from "./internal-auth";
import { serviceFetch, serviceOrigin } from "./service-http";

export const NOTIFICATION_SERVICE = "notification";
export const NOTIFICATION_SERVICE_PORT = 3010;
export const NOTIFICATION_INTERNAL_PATH = "/internal/v1/notifications";

export type NotificationRecipientRole =
  | "CUSTOMER"
  | "WAREHOUSE"
  | "OWNER"
  | "ADMIN";

export type NotificationEventType =
  | "ORDER_CREATED"
  | "ORDER_SHIPPING"
  | "ORDER_DELIVERED"
  | "ORDER_RETURN"
  | "LOW_STOCK"
  | "STOCK_COUNT_PENDING";

export interface NotificationPayload {
  recipientId?: string | null;
  recipientRole?: NotificationRecipientRole | null;
  type: NotificationEventType;
  title: string;
  message: string;
  link?: string | null;
}

// Bắn sự kiện tạo thông báo sang notification-service ở chế độ best-effort:
// lỗi mạng hoặc dịch vụ thông báo không sẵn sàng KHÔNG được làm hỏng luồng nghiệp vụ chính.
export async function publishNotification(
  payload: NotificationPayload,
): Promise<boolean> {
  try {
    const target = new URL(
      NOTIFICATION_INTERNAL_PATH,
      serviceOrigin(NOTIFICATION_SERVICE, NOTIFICATION_SERVICE_PORT),
    );
    const response = await serviceFetch(
      target,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...internalAuthHeaders(),
        },
        body: JSON.stringify(payload),
      },
      3000,
    );
    return response.ok;
  } catch {
    return false;
  }
}

// Định dạng mã đơn hàng ngắn gọn hiển thị trong tiêu đề/nội dung thông báo.
export function shortOrderCode(orderId: string): string {
  return `#${orderId.slice(0, 8).toUpperCase()}`;
}
