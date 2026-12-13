import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface SalesReport {
  orderCount: number;
  orderTotal: number;
}

@Injectable({ providedIn: 'root' })
export class ReportingApiService {
  private readonly http = inject(HttpClient);

  salesSummary() {
    return this.http.get<SalesReport>('/api/sales-reports');
  }
}
