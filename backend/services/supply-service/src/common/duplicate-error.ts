/**
 * Nhận diện lỗi vi phạm ràng buộc UNIQUE của MySQL (mã ER_DUP_ENTRY).
 *
 * TypeORM thường bọc lỗi gốc từ driver trong thuộc tính `driverError`, nên cần kiểm
 * tra ở cả hai cấp. Dùng để dịch lỗi trùng khóa/ghi lại (Idempotency, Inbox, mã
 * chứng từ...) thành phản hồi 409 theo hợp đồng API thay vì lỗi 500.
 */
export function isDuplicateEntryError(error: unknown): boolean {
  const candidate = error as {
    code?: string;
    driverError?: { code?: string };
    message?: string;
  };
  const code = candidate?.driverError?.code ?? candidate?.code;
  if (code === 'ER_DUP_ENTRY') {
    return true;
  }
  return typeof candidate?.message === 'string' && candidate.message.includes('Duplicate entry');
}
