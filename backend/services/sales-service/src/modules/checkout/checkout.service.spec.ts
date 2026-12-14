import { BadGatewayException, BadRequestException, UnprocessableEntityException } from '@nestjs/common';
import { CouponsService } from '../coupons/coupons.service';
import { computeCartHash } from './cart-hash.util';
import { fetchCustomerAddress, requestShippingQuote } from './checkout.clients';
import { parseCreateQuote } from './checkout.dto';
import { CheckoutService, QUOTE_TTL_MS } from './checkout.service';

jest.mock('./checkout.clients', () => ({
  fetchCustomerAddress: jest.fn(),
  requestShippingQuote: jest.fn(),
}));

const now = new Date('2026-12-14T03:00:00Z');
const address = { recipient: 'Nguyễn Văn An', phone: '0905123456', addressText: '120 Nguyễn Tất Thành, Quy Nhơn' };

const line = (over: object = {}) => ({
  productId: 'p-normal', quantity: '1.500', version: 1, available: true, sku: 'HD', name: 'Hạt điều',
  unit: 'Kg', listUnitPrice: '240000', saleUnitPrice: '240000', lineTotal: '360000', ...over,
});
const promo = (over: object = {}) => line({
  productId: 'p-promo', quantity: '2.000', name: 'Cà phê', unit: 'Gói',
  listUnitPrice: '200000', saleUnitPrice: '180000', ...over,
});

const coupon = {
  id: 'coup-1', normalizedCode: 'LASTSLOT30K', type: 'FIXED', value: '30000', maxDiscount: null,
  minEligibleSubtotal: '250000', startsAt: new Date('2026-11-01Z'), endsAt: new Date('2026-12-31Z'),
  totalLimit: 5, perCustomerLimit: 1, reservedCount: 0, committedCount: 0, status: 'ACTIVE', version: 1,
};

function setup(items: object[], opts: { subtotal?: string | null; coupon?: object | null } = {}) {
  const cart = {
    get: jest.fn().mockResolvedValue({
      id: 'cart-1', version: 1, items, subtotal: opts.subtotal === undefined ? '1' : opts.subtotal,
    }),
  };
  const couponRepo = { findOneBy: jest.fn().mockResolvedValue(opts.coupon === undefined ? coupon : opts.coupon) };
  const counterRepo = { findOneBy: jest.fn().mockResolvedValue(null) };
  const coupons = new CouponsService(couponRepo as any, counterRepo as any, {} as any);
  const quoteRepo = { insert: jest.fn() };
  const service = new CheckoutService(quoteRepo as any, cart as any, coupons);
  return { service, quoteRepo };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchCustomerAddress).mockResolvedValue(address);
  jest.mocked(requestShippingQuote).mockResolvedValue({ quoteId: 'shqt-1', fee: '25000' });
});

describe('createQuote', () => {
  it('2 gói × 200.000 + phí 25.000 = 425.000, hạn 15 phút', async () => {
    const { service, quoteRepo } = setup([line({
      productId: 'p1', quantity: '2.000', listUnitPrice: '200000', saleUnitPrice: '200000',
    })]);
    const result = await service.createQuote('u1', { addressId: 'addr-1' }, now);

    expect(result).toMatchObject({
      goodsSubtotal: '400000', productDiscountTotal: '0', couponDiscountTotal: '0',
      shippingFee: '25000', grandTotal: '425000', couponCode: null,
      expiresAt: new Date(now.getTime() + QUOTE_TTL_MS).toISOString(),
    });
    const saved = quoteRepo.insert.mock.calls[0][0];
    expect(saved).toMatchObject({
      id: result.quoteId, customerId: 'u1', couponId: null, shippingQuoteId: 'shqt-1',
      expiresAt: new Date('2026-12-14T03:15:00Z'),
      addressSnapshot: { recipient: 'Nguyễn Văn An', phone: '0905123456', address_text: address.addressText },
    });
    expect(saved.cartHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('tách giảm giá sản phẩm khỏi giá niêm yết', async () => {
    const { service } = setup([promo()]);
    const result = await service.createQuote('u1', { addressId: 'a' }, now);
    // niêm yết 400.000, giảm 40.000, phí 25.000
    expect(result).toMatchObject({ goodsSubtotal: '400000', productDiscountTotal: '40000', grandTotal: '385000' });
    expect(result.items[0]).toMatchObject({ isPromotedItem: true, productDiscount: '40000', linePayable: '360000' });
  });

  it('mã chỉ chia cho hàng nguyên giá, khớp công thức của đơn mẫu', async () => {
    const { service, quoteRepo } = setup([line(), promo()]);
    const result = await service.createQuote('u1', { addressId: 'a', couponCode: 'LASTSLOT30K' }, now);

    // niêm yết 360.000 + 400.000, giảm sản phẩm 40.000, mã 30.000, phí 25.000
    expect(result).toMatchObject({
      goodsSubtotal: '760000', productDiscountTotal: '40000', couponDiscountTotal: '30000',
      couponCode: 'LASTSLOT30K', grandTotal: '715000',
    });
    const [normal, promoted] = result.items;
    expect(normal).toMatchObject({ allocatedCouponDiscount: '30000', linePayable: '330000' });
    expect(promoted).toMatchObject({ allocatedCouponDiscount: '0', linePayable: '360000' });
    expect(quoteRepo.insert.mock.calls[0][0].couponId).toBe('coup-1');
    const totals = quoteRepo.insert.mock.calls[0][0].totalsSnapshot;
    expect(totals.lines.reduce((sum: number, row: any) => sum + Number(row.line_payable), 0))
      .toBe(Number(totals.grand_total) - Number(totals.shipping_fee));
  });

  it('không lấy được phí giao: trả SHIPPING_QUOTE_UNAVAILABLE và không lưu', async () => {
    jest.mocked(requestShippingQuote).mockResolvedValue(null);
    const { service, quoteRepo } = setup([line()]);
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error).toBeInstanceOf(BadGatewayException);
    expect(error.getResponse()).toMatchObject({ code: 'SHIPPING_QUOTE_UNAVAILABLE' });
    expect(quoteRepo.insert).not.toHaveBeenCalled();
  });

  it('địa chỉ không tồn tại: 422, không gọi shipping, không lưu', async () => {
    jest.mocked(fetchCustomerAddress).mockResolvedValue('NOT_FOUND');
    const { service, quoteRepo } = setup([line()]);
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error).toBeInstanceOf(UnprocessableEntityException);
    expect(error.getResponse()).toMatchObject({ code: 'ADDRESS_NOT_FOUND' });
    expect(requestShippingQuote).not.toHaveBeenCalled();
    expect(quoteRepo.insert).not.toHaveBeenCalled();
  });

  it('customer-service lỗi: 502', async () => {
    jest.mocked(fetchCustomerAddress).mockResolvedValue(null);
    const { service } = setup([line()]);
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error).toBeInstanceOf(BadGatewayException);
    expect(error.getResponse()).toMatchObject({ code: 'CUSTOMER_SERVICE_UNAVAILABLE' });
  });

  it('mã không hợp lệ: không tốn lượt báo phí giao', async () => {
    const { service, quoteRepo } = setup([line()], { coupon: null });
    const error = await service.createQuote('u1', { addressId: 'a', couponCode: 'NOPE' }, now).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'COUPON_INELIGIBLE' });
    expect(requestShippingQuote).not.toHaveBeenCalled();
    expect(quoteRepo.insert).not.toHaveBeenCalled();
  });

  it('giỏ trống', async () => {
    const { service } = setup([], { subtotal: '0' });
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'CART_EMPTY' });
  });

  it('catalog lỗi: 502, không đoán giá', async () => {
    const { service, quoteRepo } = setup([line({ available: false })], { subtotal: null });
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error).toBeInstanceOf(BadGatewayException);
    expect(error.getResponse()).toMatchObject({ code: 'CATALOG_UNAVAILABLE' });
    expect(quoteRepo.insert).not.toHaveBeenCalled();
  });

  it('có món ngừng bán: từ chối và nêu productIds', async () => {
    const { service } = setup([line(), promo({ available: false, listUnitPrice: null, saleUnitPrice: null })]);
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'CART_ITEM_UNAVAILABLE', productIds: ['p-promo'] });
  });

  it('giá khuyến mãi cao hơn niêm yết: lỗi dữ liệu catalog', async () => {
    const { service } = setup([line({ saleUnitPrice: '250000' })]);
    const error = await service.createQuote('u1', { addressId: 'a' }, now).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'CATALOG_PRICE_INVALID' });
  });

  it('gửi cho shipping đúng tổng hàng và danh sách món', async () => {
    const { service } = setup([line()]);
    await service.createQuote('u1', { addressId: 'a' }, now);
    expect(requestShippingQuote).toHaveBeenCalledWith({
      customerId: 'u1', address, goodsSubtotal: '360000',
      items: [{ productId: 'p-normal', quantity: '1.500' }],
    });
  });
});

describe('computeCartHash', () => {
  const a = { productId: 'a', quantity: '1.000', listUnitPrice: '100', saleUnitPrice: '100' };
  const b = { productId: 'b', quantity: '2.000', listUnitPrice: '200', saleUnitPrice: '150' };

  it('không phụ thuộc thứ tự dòng', () => {
    expect(computeCartHash([a, b])).toBe(computeCartHash([b, a]));
  });

  it.each([
    ['số lượng', { ...a, quantity: '2.000' }],
    ['giá bán', { ...a, saleUnitPrice: '90' }],
    ['giá niêm yết', { ...a, listUnitPrice: '110' }],
    ['món', { ...a, productId: 'c' }],
  ])('đổi %s thì hash đổi', (_name, changed) => {
    expect(computeCartHash([changed, b])).not.toBe(computeCartHash([a, b]));
  });
});

describe('parseCreateQuote', () => {
  it('nhận addressId và chuẩn hóa mã', () => {
    expect(parseCreateQuote({ addressId: ' addr-1 ', couponCode: ' giam10pt ' }))
      .toEqual({ addressId: 'addr-1', couponCode: 'GIAM10PT' });
  });

  it.each([undefined, null, ''])('couponCode %p nghĩa là không dùng mã', (couponCode) => {
    expect(parseCreateQuote({ addressId: 'a', couponCode })).toEqual({ addressId: 'a' });
  });

  it.each([undefined, '', 5, 'a/b', '../x', 'a b', 'x'.repeat(65)])('từ chối addressId %p', (addressId) => {
    expect(() => parseCreateQuote({ addressId })).toThrow(BadRequestException);
  });

  it.each(['ab', 'có dấu', 123])('từ chối couponCode %p', (couponCode) => {
    expect(() => parseCreateQuote({ addressId: 'a', couponCode })).toThrow(BadRequestException);
  });

  it('body rỗng', () => {
    expect(() => parseCreateQuote(undefined)).toThrow(BadRequestException);
  });
});
