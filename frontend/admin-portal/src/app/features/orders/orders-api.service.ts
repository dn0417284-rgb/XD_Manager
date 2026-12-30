import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Order } from '../../../../../shared/api';

@Injectable({ providedIn: 'root' })
export class OrdersApiService {
  private readonly http = inject(HttpClient);

  list() { return this.http.get<Order[]>('/api/orders'); }

  updateStatus(id: string, status: Order['status']) {
    return this.http.patch<Order>(`/api/orders/${encodeURIComponent(id)}/status`, { status });
  }

  confirmCodPayment(id: string) {
    return this.http.post<Order>(`/api/orders/${encodeURIComponent(id)}/payment/confirm-cod`, {});
  }

  refundManually(id: string, reference: string) {
    return this.http.post<Order>(`/api/refunds/manual`, {
      orderId: id,
      reference,
    });
  }

  listReturns() { return this.http.get<Order[]>('/api/orders/returns'); }
  resolveReturn(
    id: string,
    action: 'APPROVE' | 'REJECT' | 'RECEIVED' | 'REFUNDED',
    refundReference?: string,
    items?: { productId: string; condition: 'GOOD' | 'DAMAGED' | 'OBSOLETE' }[],
  ) {
    return this.http.patch<Order>(`/api/orders/${encodeURIComponent(id)}/return`, { action, refundReference, items });
  }
}
