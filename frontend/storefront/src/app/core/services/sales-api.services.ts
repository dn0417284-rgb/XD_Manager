import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface CartItem {
  id: string; productId: string; name: string; sku?: string; unit?: string;
  quantity: number; saleUnitPrice: number; listUnitPrice?: number; imageUrl?: string;
}
export interface Cart { id: string; version: number; items: CartItem[]; }
export interface CheckoutQuote {
  id: string; expiresAt: string; goodsSubtotal: number; productDiscountTotal: number;
  couponDiscountTotal: number; shippingFee: number; grandTotal: number;
}
export interface Order {
  id: string; code: string; status: string; paymentMethod: 'COD' | 'ONLINE';
  goodsSubtotal: number; productDiscountTotal: number; couponDiscountTotal: number;
  shippingFee: number; grandTotal: number; createdAt: string;
  recipientSnapshot?: { recipient: string; phone: string; address_text: string };
  items?: Array<{ nameSnapshot: string; quantity: number; saleUnitPrice: number; linePayable: number }>;
}
export interface ReturnRequest {
  id: string; code: string; orderId: string; status: string; reason: string;
  expectedRefund: number; requestedAt: string;
}
export interface Coupon { id: string; normalizedCode: string; name: string; type: 'FIXED' | 'PERCENT'; value: number; maxDiscount?: number; minEligibleSubtotal: number; startsAt: string; endsAt: string; status: string; }
export interface ReportSummary { totalOrders: number; totalRevenue: number; pendingOrders: number; returnedOrders: number; }

/**
 * Gateway adapter for Sales + Reporting.
 * Endpoint paths are centralized here because docs/06 and docs/08 API contracts
 * must be agreed by the team before integration. Adjust paths/DTO mapping here,
 * not inside page components.
 */
@Injectable({ providedIn: 'root' })
export class SalesApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api';

  getCart(): Observable<Cart> { return this.http.get<Cart>(`${this.baseUrl}/cart`); }
  addCartItem(productId: string, quantity: number): Observable<Cart> {
    return this.http.post<Cart>(`${this.baseUrl}/cart/items`, { productId, quantity });
  }
  updateCartItem(itemId: string, quantity: number): Observable<Cart> {
    return this.http.patch<Cart>(`${this.baseUrl}/cart/items/${itemId}`, { quantity });
  }
  removeCartItem(itemId: string): Observable<void> { return this.http.delete<void>(`${this.baseUrl}/cart/items/${itemId}`); }

  createCheckoutQuote(payload: { addressId: string; couponCode?: string; paymentMethod: 'COD' | 'ONLINE'; note?: string }): Observable<CheckoutQuote> {
    return this.http.post<CheckoutQuote>(`${this.baseUrl}/checkout/quotes`, payload);
  }
  placeOrder(quoteId: string, idempotencyKey: string): Observable<Order> {
    return this.http.post<Order>(`${this.baseUrl}/orders`, { quoteId }, { headers: { 'Idempotency-Key': idempotencyKey } });
  }

  getOrders(status?: string): Observable<Order[]> {
    let params = new HttpParams(); if (status) params = params.set('status', status);
    return this.http.get<Order[]>(`${this.baseUrl}/orders`, { params });
  }
  getOrder(id: string): Observable<Order> { return this.http.get<Order>(`${this.baseUrl}/orders/${id}`); }
  requestCancellation(orderId: string, reason: string): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/orders/${orderId}/cancellation-requests`, { reason });
  }

  getReturns(): Observable<ReturnRequest[]> { return this.http.get<ReturnRequest[]>(`${this.baseUrl}/returns`); }
  createReturn(payload: { orderId: string; reason: string; items: Array<{ orderItemId: string; quantity: number }> }): Observable<ReturnRequest> {
    return this.http.post<ReturnRequest>(`${this.baseUrl}/returns`, payload);
  }
  getCoupons(): Observable<Coupon[]> { return this.http.get<Coupon[]>(`${this.baseUrl}/coupons`); }
  validateCoupon(code: string, subtotal: number): Observable<{ valid: boolean; discountAmount: number; message?: string }> {
    return this.http.post<{ valid: boolean; discountAmount: number; message?: string }>(`${this.baseUrl}/coupons/validate`, { code, subtotal });
  }
  getReport(from: string, to: string): Observable<ReportSummary> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<ReportSummary>(`${this.baseUrl}/reports/sales/summary`, { params });
  }
}
