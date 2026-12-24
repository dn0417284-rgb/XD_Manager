import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { catchError, forkJoin, of } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api.service';
import { ReportingApiService, type InventoryReport, type OrdersReport, type PaymentReport, type ReceiptsReport, type RevenueRow, type SupplierReport } from './reporting-api.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './sales-report.component.html',
  styleUrl: './sales-report.component.css',
})
export class SalesReportComponent {
  private readonly api = inject(ReportingApiService);
  readonly from = signal(this.dateDaysAgo(29));
  readonly to = signal(this.dateDaysAgo(0));
  readonly loading = signal(true);
  readonly error = signal('');
  readonly warning = signal('');
  readonly refreshedAt = signal<Date | null>(null);
  readonly revenue = signal<RevenueRow[]>([]);
  readonly orders = signal<OrdersReport | null>(null);
  readonly inventory = signal<InventoryReport | null>(null);
  readonly payments = signal<PaymentReport | null>(null);
  readonly receipts = signal<ReceiptsReport | null>(null);
  readonly suppliers = signal<SupplierReport[]>([]);

  constructor() { this.load(); }

  private dateDaysAgo(days: number) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  setFrom(value: string) { this.from.set(value); }
  setTo(value: string) { this.to.set(value); }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.warning.set('');
    const from = this.from();
    const to = this.to();
    forkJoin({
      revenue: this.api.revenue(from, to).pipe(catchError(() => of(null))),
      orders: this.api.orders(from, to).pipe(catchError(() => of(null))),
      inventory: this.api.inventory(from, to).pipe(catchError(() => of(null))),
      payments: this.api.payments(from, to).pipe(catchError(() => of(null))),
      receipts: this.api.receipts(from, to).pipe(catchError(() => of(null))),
      suppliers: this.api.suppliers(from, to).pipe(catchError(() => of(null))),
    }).subscribe({
      next: data => {
        this.revenue.set(data.revenue ?? []);
        this.orders.set(data.orders);
        this.inventory.set(data.inventory);
        this.payments.set(data.payments);
        this.receipts.set(data.receipts);
        this.suppliers.set(data.suppliers ?? []);
        const failed = Object.entries(data).filter(([, result]) => result === null).map(([name]) => name);
        this.warning.set(failed.length ? `Một số báo cáo chưa tải được (${failed.join(', ')}). Kiểm tra các service tương ứng; những phần còn lại vẫn hiển thị.` : '');
        this.refreshedAt.set(new Date());
        this.loading.set(false);
      },
      error: error => {
        this.error.set(apiErrorMessage(error, 'Không tải được báo cáo. Kiểm tra Reporting và các dịch vụ nguồn.'));
        this.loading.set(false);
      },
    });
  }

  statusEntries(values: Record<string, number> | null | undefined) { return Object.entries(values ?? {}); }
  movementEntries(values: InventoryReport['byMovementType'] | undefined) { return Object.entries(values ?? {}); }
  totalRevenue() { return this.revenue().reduce((sum, row) => sum + row.revenue, 0); }
  totalSuccessfulOrders() { return this.revenue().reduce((sum, row) => sum + row.successfulCount, 0); }
}
