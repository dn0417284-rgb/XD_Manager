/** "1.500" -> 1500n. Chỉ nhận số dương, tối đa 3 chữ số thập phân. */
export function toMilli(quantity: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(quantity);
  if (!match) throw new RangeError(`Số lượng không hợp lệ: ${quantity}`);
  return BigInt(match[1]) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0'));
}

export function formatMilli(milli: bigint): string {
  return `${milli / 1000n}.${(milli % 1000n).toString().padStart(3, '0')}`;
}

/** Thành tiền (đồng), làm tròn ROUND_HALF_UP. */
export function multiplyQtyAndPrice(quantity: string, unitPrice: string): bigint {
  return (toMilli(quantity) * BigInt(unitPrice) + 500n) / 1000n;
}
