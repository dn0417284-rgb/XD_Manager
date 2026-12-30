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

  preset(range: 'today' | '7' | '30' | 'month') {
    const end = new Date();
    const start = new Date(end);
    if (range === 'today') {
      // Keep both bounds on the current local calendar day.
    } else if (range === 'month') {
      start.setDate(1);
    } else {
      start.setDate(start.getDate() - (Number(range) - 1));
    }
    this.from.set(this.formatDate(start));
    this.to.set(this.formatDate(end));
    this.load();
  }

  private formatDate(date: Date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.warning.set('');
    const from = this.from();
    const to = this.to();
    forkJoin({
      revenue: this.api.revenue(from, to).pipe(catchError(error => { console.error('[Admin report] revenue request failed', error); return of(null); })),
      orders: this.api.orders(from, to).pipe(catchError(error => { console.error('[Admin report] orders request failed', error); return of(null); })),
      inventory: this.api.inventory(from, to).pipe(catchError(error => { console.error('[Admin report] inventory request failed', error); return of(null); })),
      payments: this.api.payments(from, to).pipe(catchError(error => { console.error('[Admin report] payments request failed', error); return of(null); })),
      receipts: this.api.receipts(from, to).pipe(catchError(error => { console.error('[Admin report] receipts request failed', error); return of(null); })),
      suppliers: this.api.suppliers(from, to).pipe(catchError(error => { console.error('[Admin report] suppliers request failed', error); return of(null); })),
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
  paymentStatusLabel(status: string) {
    return ({ PENDING: 'Đang chờ thanh toán', PAID: 'Đã thanh toán', EXPIRED: 'Hết hạn', CANCELLED: 'Đã hủy', REFUNDED: 'Đã hoàn tiền', FAILED: 'Thất bại', PROCESSING: 'Đang xử lý' } as Record<string, string>)[status] ?? status;
  }
  movementTypeLabel(type: string) {
    return ({ OPENING: 'Tồn đầu kỳ', RECEIPT: 'Nhập hàng', RESERVE: 'Giữ hàng', RELEASE: 'Giải phóng giữ hàng', CONSUME: 'Xuất bán', SALE: 'Xuất bán', ADJUSTMENT: 'Điều chỉnh tồn', COUNT: 'Kiểm kê', RETURN: 'Hàng hoàn', DAMAGED_RETURN: 'Hàng hoàn hỏng', TRANSFER: 'Điều chuyển' } as Record<string, string>)[type] ?? type;
  }
  totalRevenue() { return this.revenue().reduce((sum, row) => sum + row.revenue, 0); }
  totalSuccessfulOrders() { return this.revenue().reduce((sum, row) => sum + row.successfulCount, 0); }
  cancelledOrders() { return this.orders()?.byStatus['CANCELLED'] ?? 0; }
  chartPoints() {
    const rows = this.revenue();
    if (!rows.length) return '';
    const max = Math.max(1, ...rows.map(row => row.revenue));
    return rows.map((row, index) => `${rows.length === 1 ? 50 : 6 + index * 88 / (rows.length - 1)},${94 - row.revenue * 82 / max}`).join(' ');
  }
  statusChartStyle() {
    const entries = Object.entries(this.orders()?.byStatus ?? {});
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    if (!total) return 'conic-gradient(#e8eeeb 0deg 360deg)';
    const colors = ['#3a8067', '#df9b51', '#6687b5', '#c96c62', '#8d75aa', '#7a9390'];
    let angle = 0;
    const stops = entries.map(([, count], index) => {
      const next = angle + count * 360 / total;
      const stop = `${colors[index % colors.length]} ${angle}deg ${next}deg`;
      angle = next;
      return stop;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }
  topProducts() { return (this.orders()?.products ?? []).slice(0, 5); }
  outOfStockCount() { return (this.inventory()?.balances ?? []).filter(row => Number(row.available) <= 0).length; }
}
