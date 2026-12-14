export interface QuoteLine {
  lineId: string;
  amount: bigint;
  isPromotedItem: boolean;
}

export function calcDiscount(
  type: 'PERCENT' | 'FIXED', value: bigint, eligible: bigint, maxDiscount: bigint | null,
): bigint {
  let discount = type === 'PERCENT' ? (eligible * value + 50n) / 100n : value;
  if (maxDiscount !== null && discount > maxDiscount) discount = maxDiscount;
  return discount > eligible ? eligible : discount;
}

/** Largest-remainder trên các dòng nguyên giá; phần dư bằng nhau thì lineId nhỏ được trước. */
export function allocateDiscount(lines: QuoteLine[], total: bigint): Map<string, bigint> {
  const result = new Map(lines.map((line) => [line.lineId, 0n]));
  const eligible = lines.filter((line) => !line.isPromotedItem);
  const sum = eligible.reduce((acc, line) => acc + line.amount, 0n);
  if (total === 0n) return result;
  if (total < 0n || total > sum) throw new RangeError('Số tiền giảm vượt phần được áp dụng.');

  let left = total;
  const parts = eligible.map((line) => {
    const share = (total * line.amount) / sum;
    result.set(line.lineId, share);
    left -= share;
    return { lineId: line.lineId, remainder: (total * line.amount) % sum };
  });
  parts.sort((a, b) =>
    a.remainder !== b.remainder ? (a.remainder > b.remainder ? -1 : 1) : a.lineId < b.lineId ? -1 : 1);
  for (let i = 0; left > 0n; i++, left--) {
    result.set(parts[i].lineId, result.get(parts[i].lineId)! + 1n);
  }
  return result;
}
