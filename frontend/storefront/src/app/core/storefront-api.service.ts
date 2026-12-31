import { HttpClient, HttpHeaders } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { Order, Product, Shipment } from "../../../../shared/api";
import { CustomerApi, CustomerAddress } from "../../../../shared/customer-api";

@Injectable({ providedIn: "root" })
export class StorefrontApiService {
  private readonly http = inject(HttpClient);
  private readonly customer = inject(CustomerApi);

  products() {
    return this.http.get<Product[]>("/api/products");
  }

  inventoryAvailability() {
    return this.http.get<{ productId: string; available: string }[]>("/api/public/inventory/availability");
  }

  product(id: string) {
    return this.http.get<Product>("/api/products/" + encodeURIComponent(id));
  }

  suggestProducts(query: string) {
    return this.http.get<Product[]>("/api/products/suggest", { params: { q: query } });
  }

  // Ghi nhận từ khóa khách tìm nhưng không có sản phẩm nào để OWNER biết nhu cầu thị trường.
  recordDemand(keyword: string) {
    return this.http.post<{ data: { id: string; keyword: string; searchCount: number } }>(
      "/api/product-demands",
      { keyword },
    );
  }

  cart() {
    return this.http.get<{ items: { product: Product; quantity: number }[]; count: number; total: number }>('/api/cart');
  }

  setCartItem(productId: string, quantity: number) {
    return this.http.put<{ success: boolean; productId: string; quantity: number }>(`/api/cart/items/${encodeURIComponent(productId)}`, { quantity });
  }

  removeCartItem(productId: string) {
    return this.http.delete<{ success: boolean }>(`/api/cart/items/${encodeURIComponent(productId)}`);
  }

  clearCart() {
    return this.http.delete<{ success: boolean }>('/api/cart');
  }

  addresses() {
    return this.customer.getAddresses();
  }

  createAddress(input: { recipient: string; phone: string; addressText: string; isDefault: boolean }) {
    return this.customer.createAddress(input);
  }

  createOrder(items: { productId: string; quantity: number }[], addressId: string, paymentMethod: 'MOMO' | 'COD') {
    return this.http.post<Order>("/api/orders", { items, addressId, paymentMethod });
  }

  order(id: string) {
    return this.http.get<Order>("/api/orders/" + encodeURIComponent(id));
  }

  myOrders() {
    return this.http.get<Order[]>('/api/orders/me', {
      headers: new HttpHeaders({ 'Cache-Control': 'no-cache, no-store', Pragma: 'no-cache' }),
    });
  }

  codQuota() {
    return this.http.get<{ limit: number; used: number; remaining: number }>('/api/orders/cod-quota');
  }

  cancelOrder(id: string, refundAccount?: string) {
    return this.http.post<Order>(`/api/orders/${encodeURIComponent(id)}/cancel`, { refundAccount });
  }

  requestReturn(id: string, reason: string, refundAccount?: string) {
    return this.http.post<Order>(`/api/orders/${encodeURIComponent(id)}/return`, { reason, refundAccount });
  }

  shipmentByOrder(id: string) {
    return this.http.get<Shipment>(`/api/shipments/by-order/${encodeURIComponent(id)}`);
  }

  shipmentByTrackingCode(code: string) {
    return this.http.get<Shipment>(`/api/shipments/by-tracking/${encodeURIComponent(code)}`);
  }

  queryPaymentAttempt(id: string) {
    return this.http.post<unknown>(`/api/payment-attempts/${encodeURIComponent(id)}/query`, {});
  }

  sandboxResult(id: string, result: { orderId: string; requestId: string; amount: number; resultCode: 0 | 1006 }) {
    return this.http.post<unknown>(`/api/payment-attempts/${encodeURIComponent(id)}/sandbox-result`, result);
  }

  payment(id: string) {
    return this.http.get<{
      status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';
      method: 'MOMO' | 'COD';
      amount: number;
      attempts?: { id: string; requestId: string; status: string; payUrl?: string | null }[];
    }>(`/api/orders/${encodeURIComponent(id)}/payment`);
  }

  retryPayment(id: string) {
    return this.http.post<{ paymentUrl?: string | null; simulated?: boolean }>(`/api/orders/${encodeURIComponent(id)}/payment/retry`, {});
  }
}
