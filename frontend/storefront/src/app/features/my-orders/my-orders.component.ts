import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { Order, Shipment } from '../../../../../shared/api';
import { apiErrorMessage } from '../../../../../shared/auth-state';
import { StorefrontApiService } from '../../core/storefront-api.service';

interface CustomerOrderRow {
  order: Order;
  shipment: Shipment | null;
}

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './my-orders.component.html',
  styleUrl: './my-orders.component.css',
})
export class MyOrdersComponent {
  private readonly api = inject(StorefrontApiService);
  readonly rows = signal<CustomerOrderRow[] | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly copiedCode = signal('');
  readonly summary = computed(() => {
    const orders = this.rows() ?? [];
    return {
      total: orders.length,
      preparing: orders.filter(order => order.order.status === 'PREPARING').length,
      shipping: orders.filter(order => order.order.status === 'SHIPPING').length,
      completed: orders.filter(order => order.order.status === 'COMPLETED').length,
    };
  });
  readonly progressSteps = [
    { code: 'PREPARING', label: 'Đang chuẩn bị' },
    { code: 'SHIPPING', label: 'Đang giao' },
    { code: 'COMPLETED', label: 'Hoàn thành' },
  ] as const;

  constructor() { this.load(); }

  statusLabel(status: Order['status']) {
    return ({ PREPARING: 'Đang chuẩn bị', SHIPPING: 'Đang giao', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy' } as const)[status];
  }

  statusClass(status: Order['status']) {
    return `order-status order-status-${status.toLowerCase()}`;
  }

  progressIndex(status: Order['status']) {
    return status === 'PREPARING' ? 0 : status === 'SHIPPING' ? 1 : status === 'COMPLETED' ? 2 : -1;
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.api.myOrders().subscribe({
      next: orders => {
        if (!orders.length) {
          this.rows.set([]);
          this.loading.set(false);
          return;
        }
        const shipmentRequests = orders.map(order =>
          order.status === 'SHIPPING' || order.status === 'COMPLETED'
            ? this.api.shipmentByOrder(order.id).pipe(catchError(() => of(null)))
            : of(null),
        );
        forkJoin(shipmentRequests).subscribe({
          next: shipments => {
            this.rows.set(orders.map((order, index) => ({ order, shipment: shipments[index] })));
            this.loading.set(false);
          },
          error: error => {
            this.error.set(apiErrorMessage(error, 'Không tải được mã vận đơn.'));
            this.loading.set(false);
          },
        });
      },
      error: error => {
        this.error.set(apiErrorMessage(error, 'Không tải được danh sách đơn hàng.'));
        this.rows.set(null);
        this.loading.set(false);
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
