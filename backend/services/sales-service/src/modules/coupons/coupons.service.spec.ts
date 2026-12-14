import { ConflictException, ForbiddenException } from '@nestjs/common';
import { allocateDiscount, calcDiscount } from './coupon-math.util';
import { CouponsService } from './coupons.service';
import { OwnerGuard } from './owner.guard';

const base = {
  id: 'c1', normalizedCode: 'SALE', type: 'PERCENT', value: '10', maxDiscount: '50000',
  minEligibleSubtotal: '100000', startsAt: new Date('2026-11-01Z'), endsAt: new Date('2026-12-31Z'),
  totalLimit: 5, perCustomerLimit: 2, reservedCount: 0, committedCount: 0, status: 'ACTIVE', version: 1,
};
const now = new Date('2026-12-14Z');
const lines = [
  { lineId: 'a', amount: 200000n, isPromotedItem: false },
  { lineId: 'b', amount: 90000n, isPromotedItem: true },
];

function setup(coupon: object = {}, counter: object | null = null) {
  const row = { ...base, ...coupon };
  const couponRepo = { findOneBy: jest.fn().mockResolvedValue(row) };
  const counterRepo = { findOneBy: jest.fn().mockResolvedValue(counter) };
  const manager = { findOne: jest.fn().mockResolvedValue(row), update: jest.fn() };
  const dataSource = { transaction: (work: any) => work(manager) };
  return new CouponsService(couponRepo as any, counterRepo as any, dataSource as any);
}

describe('evaluateForQuote', () => {
  it.each([
    [{}, 20000n],
    [{ type: 'FIXED', value: '30000', maxDiscount: null }, 30000n],
  ])('chỉ tính trên hàng nguyên giá (%#)', async (coupon, discount) => {
    const result = await setup(coupon).evaluateForQuote('sale', 'u1', lines, now);
    expect(result.discount).toBe(discount);
    expect(result.allocations.get('b')).toBe(0n);
  });

  it.each([
    { minEligibleSubtotal: '250000' }, { status: 'INACTIVE' },
    { startsAt: new Date('2026-12-20Z') }, { endsAt: new Date('2026-12-01Z') },
  ])('COUPON_INELIGIBLE %p', async (coupon) => {
    await expect(setup(coupon).evaluateForQuote('SALE', 'u1', lines, now))
      .rejects.toMatchObject({ response: { code: 'COUPON_INELIGIBLE' } });
  });

  it('từ chối giỏ toàn hàng khuyến mãi', async () => {
    await expect(setup().evaluateForQuote('SALE', 'u1', [lines[1]], now))
      .rejects.toMatchObject({ response: { code: 'COUPON_INELIGIBLE' } });
  });

  it.each([
    [{ reservedCount: 1, committedCount: 4 }, null],
    [{}, { reservedCount: 1, committedCount: 1 }],
  ])('COUPON_LIMIT_REACHED (%#)', async (coupon, counter) => {
    await expect(setup(coupon, counter).evaluateForQuote('SALE', 'u1', lines, now))
      .rejects.toMatchObject({ response: { code: 'COUPON_LIMIT_REACHED' } });
  });
});

it('VERSION_CONFLICT khi expectedVersion cũ', async () => {
  await expect(setup({ version: 2 }).update('c1', { expectedVersion: 1, status: 'INACTIVE' }))
    .rejects.toThrow(ConflictException);
});

it('giảm giá có trần và không vượt phần được áp', () => {
  expect(calcDiscount('PERCENT', 10n, 900000n, 50000n)).toBe(50000n);
  expect(calcDiscount('FIXED', 30000n, 20000n, null)).toBe(20000n);
});

it('phân bổ đủ từng đồng, hòa thì theo lineId', () => {
  const equal = ['3', '1', '2'].map((lineId) => ({ lineId, amount: 100000n, isPromotedItem: false }));
  expect([...allocateDiscount(equal, 10000n)]).toEqual([['3', 3333n], ['1', 3334n], ['2', 3333n]]);
});

it.each(['CUSTOMER', 'ADMIN', 'WAREHOUSE', undefined])('OwnerGuard chặn %p', (role) => {
  const context = { switchToHttp: () => ({ getRequest: () => ({ user: { id: 'x', role } }) }) };
  expect(() => new OwnerGuard().canActivate(context as any)).toThrow(ForbiddenException);
});
