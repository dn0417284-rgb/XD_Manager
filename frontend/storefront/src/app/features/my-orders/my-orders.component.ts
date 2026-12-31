import { paymentStatusLabel, statusLabel } from '../../../../../shared/status-labels';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, HostListener, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { catchError, filter, forkJoin, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Order, Shipment } from '../../../../../shared/api';
import { apiErrorMessage } from '../../../../../shared/auth-state';
import { StorefrontApiService } from '../../core/storefront-api.service';

interface CustomerOrderRow {
  order: Order;
  shipment: Shipment | null;
  payment: { method: 'MOMO' | 'COD'; status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED'; expiresAt?: string } | null;
}

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './my-orders.component.html',
  styleUrl: './my-orders.component.css',
})
export class MyOrdersComponent {
  private readonly api = inject(StorefrontApiService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private lastLoadAt = 0;
  private loadVersion = 0;
  readonly rows = signal<CustomerOrderRow[] | null>(null);
  readonly loading = signal(true);
  readonly now = signal(Date.now());
  readonly error = signal('');
  readonly copiedCode = signal('');
  readonly retryingOrderId = signal('');
  readonly returnFormOrderId = signal('');
  readonly returnReason = signal('');
  readonly returnAccount = signal('');
  readonly returnBusy = signal(false);
  readonly summary = computed(() => {
    const orders = this.rows() ?? [];
    return {
      total: orders.length,
      preparing: orders.filter(order => order.order.status === 'PREPARING').length,
      shipping: orders.filter(order => order.order.status === 'SHIPPING').length,
      completed: orders.filter(order => order.order.status === 'COMPLETED').length,
    };
  });
  readonly progressSteps = ['PREPARING', 'SHIPPING', 'COMPLETED'] as const;
  readonly statusLabel = statusLabel;

  constructor() {
    this.load();
    const timer = window.setInterval(() => this.now.set(Date.now()), 1000);
    this.destroyRef.onDestroy(() => window.clearInterval(timer));
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd && event.urlAfterRedirects.split(/[?#]/)[0] === '/my-orders'),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.refreshIfResumed());
  }

  @HostListener('window:pageshow') onPageShow() { this.refreshIfResumed(true); }
  @HostListener('document:visibilitychange') onVisibilityChange() {
    if (document.visibilityState === 'visible') this.refreshIfResumed();
  }

  private refreshIfResumed(force = false) {
    if (force || Date.now() - this.lastLoadAt > 1500) this.load();
  }

  statusClass(status: Order['status']) { return `order-status order-status-${status.toLowerCase()}`; }
  progressIndex(status: Order['status']) { return status === 'PREPARING' ? 0 : status === 'SHIPPING' ? 1 : status === 'COMPLETED' ? 2 : -1; }

  load() {
    const version = ++this.loadVersion;
    this.lastLoadAt = Date.now();
    this.loading.set(this.rows() === null);
    this.error.set('');
    this.api.myOrders().subscribe({
      next: orders => {
        if (version !== this.loadVersion) return;
        if (!orders.length) {
          this.rows.set([]);
          this.loading.set(false);
          return;
        }
        this.rows.set(orders.map(order => ({
          order,
          shipment: null,
          payment: order.paymentMethod && order.paymentStatus
            ? { method: order.paymentMethod, status: order.paymentStatus, expiresAt: order.paymentExpiresAt }
            : null,
        })));
        this.loading.set(false);

        const shipmentRequests = orders.map(order =>
          order.status === 'SHIPPING' || order.status === 'COMPLETED'
            ? this.api.shipmentByOrder(order.id).pipe(catchError(() => of(null)))
            : of(null),
        );
        forkJoin(shipmentRequests).subscribe({
          next: shipments => {
            if (version !== this.loadVersion) return;
            this.rows.update(rows => rows?.map((row, index) => ({ ...row, shipment: shipments[index] })) ?? rows);
          },
          error: error => this.error.set(apiErrorMessage(error, 'Không tải được mã vận đơn.')),
        });
      },
      error: error => {
        if (version !== this.loadVersion) return;
        this.error.set(apiErrorMessage(error, 'Không tải được danh sách đơn hàng.'));
        this.loading.set(false);
      },
    });
  }

  canRetryPayment(row: CustomerOrderRow) {
    return row.order.status === 'PREPARING' && row.payment?.method === 'MOMO' &&
      row.payment.status === 'PENDING' && !!row.payment.expiresAt && Date.parse(row.payment.expiresAt) > this.now();
  }

  remainingPaymentTime(row: CustomerOrderRow) {
    const remaining = Math.max(0, Date.parse(row.payment?.expiresAt ?? '') - this.now());
    const minutes = Math.floor(remaining / 60_000);
    const seconds = Math.floor((remaining % 60_000) / 1000);
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  paymentMethodLabel(method: 'MOMO' | 'COD') { return method === 'MOMO' ? 'Ví MoMo' : 'Thanh toán khi nhận hàng (COD)'; }
  paymentStatusLabel(status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED', method: 'MOMO' | 'COD', orderStatus: Order['status']) {
    if (status === 'PENDING' && method === 'COD') {
      return orderStatus === 'COMPLETED' ? 'Chờ cửa hàng xác nhận đã thu COD' : 'Thanh toán khi nhận hàng';
    }
    return paymentStatusLabel(status);
  }

  canRequestReturn(order: Order, payment: CustomerOrderRow['payment']) {
    return order.status === 'COMPLETED' && payment?.status === 'PAID' && !order.returnStatus && !!order.deliveredAt && Date.now() <= new Date(order.deliveredAt).getTime() + 3 * 24 * 60 * 60 * 1000;
  }

  openReturnForm(orderId: string) {
    this.returnFormOrderId.set(orderId);
    this.returnReason.set('');
    this.returnAccount.set('');
  }

  submitReturn(row: CustomerOrderRow) {
    if (this.returnBusy() || !this.returnReason().trim()) return;
    if (!this.returnAccount().trim()) {
      this.error.set('Cần thông tin ngân hàng, số tài khoản và tên chủ tài khoản để nhận tiền hoàn.');
      return;
    }
    this.returnBusy.set(true);
    this.error.set('');
    this.api.requestReturn(row.order.id, this.returnReason().trim(), this.returnAccount().trim() || undefined).subscribe({
      next: () => { this.returnBusy.set(false); this.returnFormOrderId.set(''); this.load(); },
      error: error => { this.returnBusy.set(false); this.error.set(apiErrorMessage(error, 'Không gửi được yêu cầu trả hàng.')); },
    });
  }

  retryPayment(orderId: string) {
    const row = this.rows()?.find(item => item.order.id === orderId);
    if (!row || !this.canRetryPayment(row)) { this.load(); return; }
    if (this.retryingOrderId()) return;
    this.retryingOrderId.set(orderId);
    this.error.set('');
    this.api.retryPayment(orderId).subscribe({
      next: result => {
        this.retryingOrderId.set('');
        if (result.paymentUrl) window.location.assign(result.paymentUrl);
        else this.load();
      },
      error: error => {
        this.error.set(apiErrorMessage(error, 'Không tạo được phiên thanh toán mới.'));
        this.retryingOrderId.set('');
        this.load();
      },
    });
  }

  async copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      this.copiedCode.set(code);
      window.setTimeout(() => {
        if (this.copiedCode() === code) this.copiedCode.set('');
      }, 1800);
    } catch {
      this.error.set('Không sao chép được mã trên thiết bị này.');
    }
  }
}
