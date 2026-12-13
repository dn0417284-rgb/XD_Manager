import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthState } from '../../../../../shared/auth-state';
import { ResourceApiService, type ResourceRow } from '../../core/services/resource-api.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
  readonly auth = inject(AuthState);
  private readonly api = inject(ResourceApiService);
  readonly products = signal<ResourceRow[] | null>(null);
  readonly stock = signal<ResourceRow[] | null>(null);
  readonly orders = signal<ResourceRow[] | null>(null);
  readonly summary = signal<ResourceRow | null>(null);
  readonly loading = signal(true);
  readonly productsError = signal(false);
  readonly stockError = signal(false);
  readonly ordersError = signal(false);
  readonly summaryError = signal(false);
  readonly anyError = computed(() => this.productsError() || this.stockError() || this.ordersError() || this.summaryError());
  readonly recentOrders = computed(() => [...(this.orders() ?? [])]
    .sort((a, b) => Date.parse(String(b['createdAt'] ?? '')) - Date.parse(String(a['createdAt'] ?? '')))
    .slice(0, 5));

  constructor() { this.load(); }

  get isAdmin() { return this.auth.hasRole('ADMIN'); }
  get isOwner() { return this.auth.hasRole('OWNER'); }
  get isWarehouse() { return this.auth.hasRole('WAREHOUSE'); }
  get roleLabel() { return this.isAdmin ? 'ADMIN · TỔNG QUAN HỆ THỐNG' : this.isOwner ? 'OWNER · TỔNG QUAN CỬA HÀNG' : 'WAREHOUSE · TỔNG QUAN KHO'; }
  get greeting() { return this.isWarehouse ? 'Chào mừng trở lại' : 'Xin chào'; }
  get intro() {
    if (this.isAdmin) return 'Theo dõi hoạt động cửa hàng và truy cập nhanh các công cụ quản trị.';
    if (this.isOwner) return 'Nắm bắt đơn hàng, kết nối với khách và điều phối hoạt động cửa hàng.';
    return 'Theo dõi dữ liệu tồn kho và truy cập nhanh các công việc vận hành kho.';
  }
  get primaryLink() { return this.isAdmin ? '/reports' : this.isOwner ? '/chat' : '/inventory'; }
  get primaryAction() { return this.isAdmin ? 'Mở báo cáo' : this.isOwner ? 'Mở hộp thư' : 'Kiểm tra tồn kho'; }

  load() {
    this.loading.set(true);
    this.products.set(null); this.stock.set(null); this.orders.set(null); this.summary.set(null);
    this.productsError.set(false); this.stockError.set(false); this.ordersError.set(false); this.summaryError.set(false);
    forkJoin({
      products: this.api.list('products').pipe(catchError(() => of(null))),
      stock: this.isWarehouse ? this.api.list('stock').pipe(catchError(() => of(null))) : of(null),
      orders: this.isAdmin ? of(null) : this.api.list('orders').pipe(catchError(() => of(null))),
      summary: this.isWarehouse ? of(null) : this.api.list('sales-reports').pipe(catchError(() => of(null))),
    }).subscribe(data => {
      this.products.set(data.products); this.productsError.set(data.products === null);
      this.stock.set(data.stock); this.stockError.set(this.isWarehouse && data.stock === null);
      this.orders.set(data.orders); this.ordersError.set(!this.isAdmin && data.orders === null);
      this.summary.set(data.summary?.[0] ?? null); this.summaryError.set(!this.isWarehouse && (data.summary === null || !data.summary.length));
      this.loading.set(false);
    });
  }

  metricValue(rows: ResourceRow[] | null, failed: boolean) { return failed ? '—' : rows === null ? '…' : rows.length; }
  productName(id: unknown) { return this.products()?.find(product => product['id'] === id)?.['name'] ?? '—'; }
  shortId(id: unknown) { const value = String(id ?? ''); return value ? value.slice(0, 8).toUpperCase() : '—'; }
  statusLabel(status: unknown) {
    const labels: Record<string, string> = { PREPARING: 'Đang chuẩn bị', SHIPPING: 'Đang giao', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy' };
    return labels[String(status)] ?? 'Chưa xác định';
  }
}
