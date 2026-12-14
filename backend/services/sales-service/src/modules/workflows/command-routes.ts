import { INVENTORY_ISSUE_EVENT, INVENTORY_RELEASE_EVENT, PAYMENT_REFUND_EVENT } from './workflow.rules';

/**
 * GIẢ ĐỊNH về inventory-service và payment-service. Đối chiếu với hợp đồng thật;
 * chỉ cần sửa trong file này. Nếu hai dịch vụ yêu cầu token, thêm vào `headers` ở OutboxRelayWorker.
 * Mọi lệnh gửi kèm header Idempotency-Key = commandId.
 */
export interface CommandRoute {
  /** Tên dịch vụ cho serviceOrigin(name, port). */
  service: 'inventory' | 'payment';
  port: number;
  path: (payload: Record<string, any>) => string;
}

const id = (value: unknown) => encodeURIComponent(String(value));

export const COMMAND_ROUTES: Record<string, CommandRoute> = {
  [INVENTORY_RELEASE_EVENT]: {
    service: 'inventory', port: 3003, path: (p) => `/reservations/${id(p.reservationId)}/release`,
  },
  [INVENTORY_ISSUE_EVENT]: {
    service: 'inventory', port: 3003, path: (p) => `/reservations/${id(p.reservationId)}/issue`,
  },
  [PAYMENT_REFUND_EVENT]: {
    service: 'payment', port: 3004, path: () => '/refunds',
  },
};

export const RELAYED_EVENT_TYPES = Object.keys(COMMAND_ROUTES);
