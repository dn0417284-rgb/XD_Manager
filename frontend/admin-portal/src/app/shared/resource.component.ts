import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { Page } from '../app.routes';
import { ResourceApiService, type ResourceRow } from '../core/services/resource-api.service';

@Component({
  imports: [CurrencyPipe],
  template: `
    <div class="admin-feature-page admin-resource-page">
      <header class="admin-page-heading">
        <div><span class="admin-page-eyebrow">DỮ LIỆU CỬA HÀNG</span><h1>{{ page.title }}</h1><p>Thông tin hiện có trong hệ thống.</p></div>
        <button class="admin-refresh-button" type="button" (click)="load()" [disabled]="loading()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></svg>{{ loading() ? 'Đang tải…' : 'Làm mới' }}</button>
      </header>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @if (loading()) {
        <section class="admin-data-card" aria-label="Đang tải dữ liệu"><div class="admin-data-card-heading"><span class="admin-loading-line"></span><span class="admin-loading-line short"></span></div><div class="admin-resource-skeleton"><i></i><i></i><i></i></div></section>
      } @else if (rows(); as data) {
        <section class="admin-data-card">
          <div class="admin-data-card-heading"><div><strong>{{ page.title }}</strong><small>{{ data.length }} bản ghi</small></div><span class="admin-record-indicator"><i></i>Dữ liệu hệ thống</span></div>
          <div class="table-wrap resource-table" style="margin-top: 0"><table>
            <thead><tr>@for (column of page.columns; track column.field) { <th scope="col">{{ column.label }}</th> }</tr></thead>
            <tbody>
              @for (row of data; track row) {
                <tr>@for (column of page.columns; track column.field) { <td>{{ column.currency ? (row[column.field] | currency:'VND') : row[column.field] }}</td> }</tr>
              } @empty { <tr><td class="admin-resource-empty" [attr.colspan]="page.columns.length"><span class="admin-empty-mark" aria-hidden="true">—</span><strong>Chưa có dữ liệu</strong><small>Dữ liệu sẽ xuất hiện tại đây khi được ghi nhận.</small></td></tr> }
            </tbody>
          </table></div>
        </section>
      }
    </div>
  `,
})
export class ResourceComponent {
  readonly page = inject(ActivatedRoute).snapshot.data['page'] as Page;
  readonly rows = signal<ResourceRow[] | null>(null);
  readonly error = signal('');
  readonly loading = signal(true);
  private readonly api = inject(ResourceApiService);

  constructor() { this.load(); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.list(this.page.endpoint).subscribe({
      next: rows => { this.rows.set(rows); this.loading.set(false); },
      error: () => { this.loading.set(false); this.error.set('Không tải được dữ liệu từ API Gateway.'); },
    });
  }
}
