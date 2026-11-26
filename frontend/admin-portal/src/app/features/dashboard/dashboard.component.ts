import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthState } from '../../../../../shared/auth-state';
import { ResourceApiService, type ResourceRow } from '../../core/services/resource-api.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
    <div class="dashboard-page" [class.dashboard-admin]="isAdmin" [class.dashboard-owner]="isOwner" [class.dashboard-warehouse]="isWarehouse">
      <section class="dashboard-hero">
        <div class="dashboard-hero-copy">
          <span class="dashboard-eyebrow">{{ roleLabel }}</span>
          <h1>{{ greeting }}, {{ auth.user()?.displayName }}</h1>
          <p>{{ intro }}</p>
          <div class="dashboard-hero-actions">
            <a class="dashboard-hero-action" [routerLink]="primaryLink">
              {{ primaryAction }}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </a>
            <button class="dashboard-refresh" type="button" (click)="load()" [disabled]="loading()" aria-label="Làm mới số liệu">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></svg>Làm mới
            </button>
          </div>
        </div>
        <div class="dashboard-hero-art" aria-hidden="true">
          <span class="dashboard-orbit dashboard-orbit-one"></span>
          <span class="dashboard-orbit dashboard-orbit-two"></span>
          <div class="dashboard-art-card"><span class="dashboard-art-dot"></span><span class="dashboard-art-line"></span><span class="dashboard-art-bars"><i></i><i></i><i></i><i></i><i></i></span></div>
        </div>
      </section>

      <section class="dashboard-metrics" aria-label="Chỉ số vận hành">
        @if (isWarehouse) {
          <article class="dashboard-metric"><span class="dashboard-metric-icon metric-icon-stock" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/></svg></span><span class="dashboard-metric-label">Mặt hàng có dữ liệu tồn</span><strong>{{ metricValue(stock(), stockError()) }}</strong><small>{{ stock()?.length ?? '—' }} mã hàng trong danh sách</small></article>
          <article class="dashboard-metric"><span class="dashboard-metric-icon metric-icon-orders" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10l4 4v14H3V3h4ZM7 3v5h10V3M7 13h10M7 17h6"/></svg></span><span class="dashboard-metric-label">Đơn hàng</span><strong>{{ metricValue(orders(), ordersError()) }}</strong><small>Đơn ghi nhận trong hệ thống</small></article>
          <article class="dashboard-metric"><span class="dashboard-metric-icon metric-icon-products" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m4 7 8-4 8 4-8 4-8-4ZM4 7v10l8 4 8-4V7M12 11v10"/></svg></span><span class="dashboard-metric-label">Sản phẩm</span><strong>{{ metricValue(products(), productsError()) }}</strong><small>Danh mục sản phẩm hiện có</small></article>
        } @else {
          <article class="dashboard-metric dashboard-metric-featured"><span class="dashboard-metric-icon metric-icon-revenue" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M7 14l4-4 4 3 6-7"/></svg></span><span class="dashboard-metric-label">Tổng giá trị đơn hàng</span>
            @if (summary(); as report) { <strong>{{ report.orderTotal | currency:'VND' }}</strong> } @else { <strong>{{ summaryError() ? '—' : '…' }}</strong> }
            <small>Giá trị cộng gộp từ đơn hàng</small></article>
          <article class="dashboard-metric"><span class="dashboard-metric-icon metric-icon-orders" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10l4 4v14H3V3h4ZM7 3v5h10V3M7 13h10M7 17h6"/></svg></span><span class="dashboard-metric-label">Đơn hàng</span>
            @if (summary(); as report) { <strong>{{ report.orderCount }}</strong> } @else { <strong>{{ summaryError() ? '—' : '…' }}</strong> }
            <small>Đơn được báo cáo hiện tại</small></article>
          <article class="dashboard-metric"><span class="dashboard-metric-icon metric-icon-products" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m4 7 8-4 8 4-8 4-8-4ZM4 7v10l8 4 8-4V7M12 11v10"/></svg></span><span class="dashboard-metric-label">Sản phẩm</span><strong>{{ metricValue(products(), productsError()) }}</strong><small>Sản phẩm trong danh mục</small></article>
        }
      </section>

      @if (anyError()) { <p class="notice notice-error dashboard-error" role="status">Một số số liệu chưa tải được. Hãy thử làm mới bảng điều khiển.</p> }

      <section class="dashboard-lower">
        @if (isWarehouse) {
          <article class="dashboard-panel dashboard-stock-panel">
            <div class="dashboard-panel-heading"><div><span class="dashboard-panel-kicker">THEO DÕI KHO</span><h2>Tồn kho hiện tại</h2></div><a routerLink="/inventory">Mở tồn kho <span aria-hidden="true">→</span></a></div>
            @if (stock(); as stockRows) {
              <div class="dashboard-data-table"><table><thead><tr><th>Mã hàng</th><th>Sản phẩm</th><th class="numeric">Có sẵn</th></tr></thead><tbody>
                @for (row of stockRows; track row['productId']) {
                  <tr><td><span class="dashboard-sku">{{ row['productId'] }}</span></td><td>{{ productName(row['productId']) }}</td><td class="numeric"><strong>{{ row['available'] }}</strong></td></tr>
                } @empty { <tr><td colspan="3" class="dashboard-empty">Chưa có dữ liệu tồn kho.</td></tr> }
              </tbody></table></div>
            } @else if (stockError()) { <div class="dashboard-inline-error">Không tải được dữ liệu tồn kho.</div> } @else { <div class="dashboard-skeleton"><i></i><i></i><i></i></div> }
          </article>
          <aside class="dashboard-panel dashboard-shortcuts-panel">
            <div class="dashboard-panel-heading"><div><span class="dashboard-panel-kicker">TRUY CẬP NHANH</span><h2>Công việc kho</h2></div></div>
            <a class="dashboard-shortcut" routerLink="/inventory"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/></svg></span><span><strong>Kiểm tra tồn kho</strong><small>Xem số lượng đang được ghi nhận</small></span><span class="shortcut-arrow">→</span></a>
            <a class="dashboard-shortcut" routerLink="/orders"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h10l4 4v14H3V3h4ZM7 3v5h10V3M7 13h10M7 17h6"/></svg></span><span><strong>Xem đơn hàng</strong><small>Đơn hàng đã ghi nhận trong hệ thống</small></span><span class="shortcut-arrow">→</span></a>
            <a class="dashboard-shortcut" routerLink="/catalog"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 7 8-4 8 4-8 4-8-4ZM4 7v10l8 4 8-4V7M12 11v10"/></svg></span><span><strong>Tra cứu sản phẩm</strong><small>Tìm mã hàng trong danh mục</small></span><span class="shortcut-arrow">→</span></a>
          </aside>
        } @else {
          <article class="dashboard-panel dashboard-orders-panel">
            <div class="dashboard-panel-heading"><div><span class="dashboard-panel-kicker">CẬP NHẬT VẬN HÀNH</span><h2>Đơn hàng gần đây</h2></div><a routerLink="/orders">Tất cả đơn hàng <span aria-hidden="true">→</span></a></div>
            @if (orders(); as orderRows) {
              <div class="dashboard-data-table"><table><thead><tr><th>Mã đơn</th><th>Ngày tạo</th><th>Trạng thái</th><th class="numeric">Giá trị</th></tr></thead><tbody>
                @for (row of recentOrders(); track row['id']) {
                  <tr><td><span class="dashboard-order-id">{{ shortId(row['id']) }}</span></td><td>{{ row['createdAt'] | date:'dd/MM/yyyy HH:mm' }}</td><td><span class="dashboard-order-status"><i></i>{{ statusLabel(row['status']) }}</span></td><td class="numeric"><strong>{{ row['total'] | currency:'VND' }}</strong></td></tr>
                } @empty { <tr><td colspan="4" class="dashboard-empty">Chưa có đơn hàng.</td></tr> }
              </tbody></table></div>
            } @else if (ordersError()) { <div class="dashboard-inline-error">Không tải được danh sách đơn hàng.</div> } @else { <div class="dashboard-skeleton"><i></i><i></i><i></i></div> }
          </article>
          <aside class="dashboard-panel dashboard-shortcuts-panel">
            <div class="dashboard-panel-heading"><div><span class="dashboard-panel-kicker">TRUY CẬP NHANH</span><h2>{{ isAdmin ? 'Quản trị hệ thống' : 'Vận hành cửa hàng' }}</h2></div></div>
            @if (isAdmin) {
              <a class="dashboard-shortcut" routerLink="/accounts"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M22 11h-6"/></svg></span><span><strong>Quản lý OWNER</strong><small>Tạo và cập nhật tài khoản quản trị</small></span><span class="shortcut-arrow">→</span></a>
              <a class="dashboard-shortcut" routerLink="/reports"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18M7 14l4-4 4 3 6-7"/></svg></span><span><strong>Xem báo cáo</strong><small>Tổng hợp số đơn và giá trị đơn</small></span><span class="shortcut-arrow">→</span></a>
              <a class="dashboard-shortcut" routerLink="/catalog"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 7 8-4 8 4-8 4-8-4ZM4 7v10l8 4 8-4V7M12 11v10"/></svg></span><span><strong>Danh mục sản phẩm</strong><small>Xem sản phẩm đang kinh doanh</small></span><span class="shortcut-arrow">→</span></a>
            } @else {
              <a class="dashboard-shortcut" routerLink="/chat"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5ZM7 10h10M7 14h6"/></svg></span><span><strong>Hộp thư khách hàng</strong><small>Xem và phản hồi hội thoại</small></span><span class="shortcut-arrow">→</span></a>
              <a class="dashboard-shortcut" routerLink="/accounts"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M22 11h-6"/></svg></span><span><strong>Quản lý nhân viên kho</strong><small>Tạo và cập nhật tài khoản WAREHOUSE</small></span><span class="shortcut-arrow">→</span></a>
              <a class="dashboard-shortcut" routerLink="/inventory"><span class="shortcut-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/></svg></span><span><strong>Theo dõi tồn kho</strong><small>Xem số lượng theo mã sản phẩm</small></span><span class="shortcut-arrow">→</span></a>
            }
          </aside>
        }
      </section>
    </div>
  `,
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
      stock: this.api.list('stock').pipe(catchError(() => of(null))),
      orders: this.api.list('orders').pipe(catchError(() => of(null))),
      summary: this.api.list('sales-reports').pipe(catchError(() => of(null))),
    }).subscribe(data => {
      this.products.set(data.products); this.productsError.set(data.products === null);
      this.stock.set(data.stock); this.stockError.set(data.stock === null);
      this.orders.set(data.orders); this.ordersError.set(data.orders === null);
      this.summary.set(data.summary?.[0] ?? null); this.summaryError.set(data.summary === null || !data.summary.length);
      this.loading.set(false);
    });
  }

  metricValue(rows: ResourceRow[] | null, failed: boolean) { return failed ? '—' : rows === null ? '…' : rows.length; }
  productName(id: unknown) { return this.products()?.find(product => product['id'] === id)?.['name'] ?? '—'; }
  shortId(id: unknown) { const value = String(id ?? ''); return value ? value.slice(0, 8).toUpperCase() : '—'; }
  statusLabel(status: unknown) { return status === 'received' ? 'Đã tiếp nhận' : String(status ?? 'Chưa xác định'); }
}
