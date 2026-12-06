/** Header chia sẻ bí mật giữa các dịch vụ nội bộ (service-to-service). */
export const INTERNAL_SECRET_HEADER = 'x-internal-secret';

/**
 * Header xác thực cho lời gọi nội bộ service-to-service.
 * Bỏ trống khi chưa cấu hình secret (chế độ phát triển).
 */
export function internalAuthHeaders(): Record<string, string> {
  const secret = process.env.INTERNAL_SHARED_SECRET;
  return secret ? { [INTERNAL_SECRET_HEADER]: secret } : {};
}
