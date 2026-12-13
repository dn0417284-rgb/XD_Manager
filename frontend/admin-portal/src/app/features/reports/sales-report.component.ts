import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/services/api.service';
import { ReportingApiService, type SalesReport } from './reporting-api.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './sales-report.component.html',
  styleUrl: './sales-report.component.css',
})
export class SalesReportComponent {
  private readonly api = inject(ReportingApiService);
  readonly report = signal<SalesReport | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly refreshedAt = signal<Date | null>(null);

  constructor() { this.load(); }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.salesSummary().subscribe({
      next: report => {
        if (!Number.isSafeInteger(report?.orderCount) || report.orderCount < 0 || !Number.isSafeInteger(report?.orderTotal) || report.orderTotal < 0) {
          this.error.set('Reporting trả về số liệu không hợp lệ.');
          this.loading.set(false);
          return;
        }
        this.report.set(report);
        this.refreshedAt.set(new Date());
        this.loading.set(false);
      },
      error: error => {
        this.error.set(apiErrorMessage(error, 'Không lấy được dữ liệu báo cáo. Hãy kiểm tra Reporting, Sales và API Gateway.'));
        this.loading.set(false);
      },
    });
  }
}
