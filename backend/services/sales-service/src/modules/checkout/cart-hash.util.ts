import { createHash } from 'crypto';

export interface HashLine {
  productId: string;
  quantity: string;
  listUnitPrice: string;
  saleUnitPrice: string;
}

/**
 * Dấu vân tay của giỏ hàng cùng giá tại thời điểm báo giá.
 * orders dùng lại hàm này để so với giỏ hiện tại: đổi món, số lượng hoặc giá đều làm hash đổi.
 * Không phụ thuộc thứ tự dòng.
 */
export function computeCartHash(lines: HashLine[]): string {
  const canonical = lines
    .map((line) => [line.productId, line.quantity, line.listUnitPrice, line.saleUnitPrice])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
