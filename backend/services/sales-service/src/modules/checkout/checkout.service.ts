import {
  BadGatewayException, Injectable, UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { CartService } from '../cart/cart.service';
import { multiplyQtyAndPrice } from '../cart/money-math.util';
import { type QuoteLine } from '../coupons/coupon-math.util';
import { CouponsService } from '../coupons/coupons.service';
import { computeCartHash } from './cart-hash.util';
import { fetchCustomerAddress, requestShippingQuote } from './checkout.clients';
import { type CreateQuoteDto } from './checkout.dto';
import {
  CheckoutQuoteEntity, type AddressSnapshot, type QuoteLineSnapshot, type TotalsSnapshot,
} from './checkout-quote.entity';

export const QUOTE_TTL_MS = 15 * 60 * 1000;

const unprocessable = (code: string, message: string, extra: object = {}) =>
  new UnprocessableEntityException({ code, message, ...extra });
const badGateway = (code: string, message: string) => new BadGatewayException({ code, message });

@Injectable()
export class CheckoutService {
  constructor(
    @InjectRepository(CheckoutQuoteEntity)
    private readonly quoteRepo: Repository<CheckoutQuoteEntity>,
    private readonly cart: CartService,
    private readonly coupons: CouponsService,
  ) {}

  /**
   * Kiểm tra giỏ và giá, lấy địa chỉ + phí giao, áp mã, rồi lưu báo giá 15 phút.
   * Chỉ ghi DB ở bước cuối: mọi lỗi trước đó đều không để lại gì.
   * Không giữ lượt coupon (việc đó thuộc transaction tạo đơn).
   */
  async createQuote(customerId: string, input: CreateQuoteDto, now = new Date()) {
    const cart = await this.cart.get(customerId);
    if (cart.items.length === 0) throw unprocessable('CART_EMPTY', 'Giỏ hàng đang trống.');
    if (cart.subtotal === null) throw badGateway('CATALOG_UNAVAILABLE', 'Không lấy được thông tin sản phẩm.');

    const unavailable = cart.items.filter((item) => !item.available);
    if (unavailable.length) {
      throw unprocessable('CART_ITEM_UNAVAILABLE', 'Giỏ có sản phẩm đã ngừng bán.', {
        productIds: unavailable.map((item) => item.productId),
      });
    }

    const priced = cart.items.map((item) => {
      const listPrice = item.listUnitPrice!;
      const salePrice = item.saleUnitPrice!;
      if (BigInt(salePrice) > BigInt(listPrice)) {
        throw badGateway('CATALOG_PRICE_INVALID', 'Giá khuyến mãi cao hơn giá niêm yết.');
      }
      const listAmount = multiplyQtyAndPrice(item.quantity, listPrice);
      const saleAmount = multiplyQtyAndPrice(item.quantity, salePrice);
      return { item, listPrice, salePrice, listAmount, saleAmount, isPromoted: BigInt(salePrice) < BigInt(listPrice) };
    });

    const goodsSubtotal = priced.reduce((sum, line) => sum + line.listAmount, 0n);
    const productDiscountTotal = priced.reduce((sum, line) => sum + (line.listAmount - line.saleAmount), 0n);

    const addressResult = await fetchCustomerAddress(customerId, input.addressId);
    if (addressResult === 'NOT_FOUND') throw unprocessable('ADDRESS_NOT_FOUND', 'Không tìm thấy địa chỉ giao hàng.');
    if (addressResult === null) throw badGateway('CUSTOMER_SERVICE_UNAVAILABLE', 'Không lấy được địa chỉ giao hàng.');

    const couponQuote = input.couponCode
      ? await this.coupons.evaluateForQuote(
        input.couponCode,
        customerId,
        priced.map<QuoteLine>((line) => ({
          lineId: line.item.productId, amount: line.saleAmount, isPromotedItem: line.isPromoted,
        })),
        now,
      )
      : null;

    const shipping = await requestShippingQuote({
      customerId,
      address: addressResult,
      goodsSubtotal: goodsSubtotal.toString(),
      items: priced.map((line) => ({ productId: line.item.productId, quantity: line.item.quantity })),
    });
    if (!shipping) {
      throw badGateway('SHIPPING_QUOTE_UNAVAILABLE', 'Không lấy được phí giao hàng, vui lòng thử lại.');
    }

    const couponDiscount = couponQuote?.discount ?? 0n;
    const shippingFee = BigInt(shipping.fee);
    const grandTotal = goodsSubtotal - productDiscountTotal - couponDiscount + shippingFee;

    const lines: QuoteLineSnapshot[] = priced.map((line) => {
      const allocated = couponQuote?.allocations.get(line.item.productId) ?? 0n;
      return {
        product_id: line.item.productId,
        sku: line.item.sku,
        name: line.item.name!,
        unit: line.item.unit,
        quantity: line.item.quantity,
        list_unit_price: line.listPrice,
        sale_unit_price: line.salePrice,
        is_promoted_item: line.isPromoted,
        product_discount: (line.listAmount - line.saleAmount).toString(),
        allocated_coupon_discount: allocated.toString(),
        line_payable: (line.saleAmount - allocated).toString(),
      };
    });

    const addressSnapshot: AddressSnapshot = {
      recipient: addressResult.recipient,
      phone: addressResult.phone,
      address_text: addressResult.addressText,
    };
    const totalsSnapshot: TotalsSnapshot = {
      goods_subtotal: goodsSubtotal.toString(),
      product_discount_total: productDiscountTotal.toString(),
      coupon_discount_total: couponDiscount.toString(),
      shipping_fee: shippingFee.toString(),
      grand_total: grandTotal.toString(),
      coupon_code: couponQuote?.code ?? null,
      lines,
    };

    const id = randomUUID();
    const expiresAt = new Date(now.getTime() + QUOTE_TTL_MS);
    await this.quoteRepo.insert({
      id,
      customerId,
      cartHash: computeCartHash(priced.map((line) => ({
        productId: line.item.productId,
        quantity: line.item.quantity,
        listUnitPrice: line.listPrice,
        saleUnitPrice: line.salePrice,
      }))),
      addressSnapshot,
      totalsSnapshot,
      couponId: couponQuote?.couponId ?? null,
      shippingQuoteId: shipping.quoteId,
      expiresAt,
    });

    return {
      quoteId: id,
      expiresAt: expiresAt.toISOString(),
      address: addressResult,
      items: lines.map((line) => ({
        productId: line.product_id,
        sku: line.sku,
        name: line.name,
        unit: line.unit,
        quantity: line.quantity,
        listUnitPrice: line.list_unit_price,
        saleUnitPrice: line.sale_unit_price,
        isPromotedItem: line.is_promoted_item,
        productDiscount: line.product_discount,
        allocatedCouponDiscount: line.allocated_coupon_discount,
        linePayable: line.line_payable,
      })),
      goodsSubtotal: totalsSnapshot.goods_subtotal,
      productDiscountTotal: totalsSnapshot.product_discount_total,
      couponCode: totalsSnapshot.coupon_code,
      couponDiscountTotal: totalsSnapshot.coupon_discount_total,
      shippingFee: totalsSnapshot.shipping_fee,
      grandTotal: totalsSnapshot.grand_total,
    };
  }
}
