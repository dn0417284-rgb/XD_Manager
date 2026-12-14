import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';

/**
 * GIẢ ĐỊNH về customer-service (cổng 3001) và shipping-service (cổng 3005).
 * Đối chiếu với hợp đồng thật; chỉ cần sửa trong file này.
 * Nếu hai dịch vụ yêu cầu token, thêm header vào `init.headers` ở đây.
 */

export interface CustomerAddress {
  recipient: string;
  phone: string;
  addressText: string;
}

export interface ShippingQuote {
  quoteId: string;
  /** Phí giao, số nguyên đồng, dạng chuỗi. */
  fee: string;
}

export interface ShippingQuoteRequest {
  customerId: string;
  address: CustomerAddress;
  goodsSubtotal: string;
  items: { productId: string; quantity: string }[];
}

const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/**
 * GET /customers/:customerId/addresses/:addressId
 * Trả 'NOT_FOUND' khi địa chỉ không tồn tại (404), null khi dịch vụ lỗi hoặc dữ liệu sai dạng.
 */
export async function fetchCustomerAddress(
  customerId: string,
  addressId: string,
): Promise<CustomerAddress | 'NOT_FOUND' | null> {
  try {
    const path = `/customers/${encodeURIComponent(customerId)}/addresses/${encodeURIComponent(addressId)}`;
    const response = await serviceFetch(new URL(path, serviceOrigin('customer', 3001)), {
      headers: { accept: 'application/json' },
    });
    if (response.status === 404) return 'NOT_FOUND';
    if (!response.ok) return null;
    const raw: any = await response.json();
    if (!text(raw?.recipient) || !text(raw?.phone) || !text(raw?.addressText)) return null;
    return { recipient: raw.recipient, phone: raw.phone, addressText: raw.addressText };
  } catch {
    return null;
  }
}

/** POST /quotes. Trả null khi không lấy được phí giao hợp lệ. */
export async function requestShippingQuote(input: ShippingQuoteRequest): Promise<ShippingQuote | null> {
  try {
    const response = await serviceFetch(new URL('/quotes', serviceOrigin('shipping', 3005)), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) return null;
    const raw: any = await response.json();
    const fee = typeof raw?.fee === 'number' && Number.isSafeInteger(raw.fee) ? String(raw.fee) : raw?.fee;
    // shipping_quote_id là char(36) nên id dài hơn sẽ không lưu được.
    if (!text(raw?.quoteId) || raw.quoteId.length > 36) return null;
    if (typeof fee !== 'string' || !/^\d{1,18}$/.test(fee)) return null;
    return { quoteId: raw.quoteId, fee: BigInt(fee).toString() };
  } catch {
    return null;
  }
}
