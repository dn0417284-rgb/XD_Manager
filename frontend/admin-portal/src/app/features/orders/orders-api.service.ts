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
}
