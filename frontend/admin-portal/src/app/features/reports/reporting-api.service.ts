import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface SalesReport { orderCount: number; orderTotal: number; }
export interface RevenueRow { period: string; orderCount: number; cancelledCount: number; refundedCount: number; successfulCount: number; revenue: number; }
export interface OrdersReport { total: number; byStatus: Record<string, number>; byPaymentMethod: Record<string, number>; products: ProductReport[]; }
export interface ProductReport { productId: string; name: string; quantity: number; revenue: number; }
export interface InventoryReport { itemCount: number; lowStock: number; balances: { productId: string; onHand: string; available: string; minStock: string; lowStock: boolean }[]; byMovementType: Record<string, { count: number; onHandDelta: number }>; }
export interface PaymentReport { total: number; byStatus: Record<string, number>; byMethod: Record<string, number>; amountByStatus: Record<string, number>; momoReconciliation: { momoPayments: number; paid: number; refunded: number; unresolved: number }; }
export interface ReceiptsReport { receiptCount: number; confirmedCount: number; confirmedValue: number; }
export interface SupplierReport { supplierId: string; supplierName: string; receiptCount: number; confirmedValue: number; }

@Injectable({ providedIn: 'root' })
export class ReportingApiService {
  private readonly http = inject(HttpClient);

  private params(from?: string, to?: string) {
    let params = new HttpParams();
    if (from) params = params.set('from', new Date(`${from}T00:00:00`).toISOString());
    if (to) params = params.set('to', new Date(`${to}T23:59:59.999`).toISOString());
    return params;
  }

  salesSummary() { return this.http.get<SalesReport>('/api/sales-reports'); }
  revenue(from?: string, to?: string) { return this.http.get<RevenueRow[]>('/api/sales-reports/revenue', { params: this.params(from, to).set('groupBy', 'day') }); }
  orders(from?: string, to?: string) { return this.http.get<OrdersReport>('/api/sales-reports/orders', { params: this.params(from, to) }); }
  inventory(from?: string, to?: string) { return this.http.get<InventoryReport>('/api/sales-reports/inventory', { params: this.params(from, to) }); }
  payments(from?: string, to?: string) { return this.http.get<PaymentReport>('/api/sales-reports/payments', { params: this.params(from, to) }); }
  receipts(from?: string, to?: string) { return this.http.get<ReceiptsReport>('/api/sales-reports/receipts', { params: this.params(from, to) }); }
  suppliers(from?: string, to?: string) { return this.http.get<SupplierReport[]>('/api/sales-reports/suppliers', { params: this.params(from, to) }); }
}
