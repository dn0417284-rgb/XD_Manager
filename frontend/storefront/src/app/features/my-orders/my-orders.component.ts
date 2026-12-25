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
  payment: { method: 'MOMO' | 'COD'; status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED' } | null;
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
  readonly progressSteps = [
    { code: 'PREPARING', label: 'Đang chuẩn bị' },
    { code: 'SHIPPING', label: 'Đang giao' },
    { code: 'COMPLETED', label: 'Hoàn thành' },
  ] as const;

  constructor() { this.load(); }

  statusLabel(status: Order['status']) {
    return ({ PREPARING: 'Đang chuẩn bị', SHIPPING: 'Đang giao', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy', CANCELLATION_REQUESTED: 'Chờ xác nhận hủy', REFUNDED: 'Đã hoàn tiền', RETURNED: 'Đã hoàn hàng' } as const)[status];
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
        const paymentRequests = orders.map(order => this.api.payment(order.id).pipe(catchError(() => of(null))));
        forkJoin({ shipments: forkJoin(shipmentRequests), payments: forkJoin(paymentRequests) }).subscribe({
          next: ({ shipments, payments }) => {
            this.rows.set(orders.map((order, index) => ({ order, shipment: shipments[index], payment: payments[index] })));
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

  paymentMethodLabel(method: 'MOMO' | 'COD') { return method === 'MOMO' ? 'Ví MoMo' : 'Thanh toán khi nhận hàng (COD)'; }
  paymentStatusLabel(status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED', method: 'MOMO' | 'COD', orderStatus: Order['status']) {
    if (status === 'PENDING' && method === 'COD') {
      return orderStatus === 'COMPLETED' ? 'Chờ cửa hàng xác nhận đã thu COD' : 'Thanh toán khi nhận hàng';
    }
    return ({ PENDING: 'Chưa thanh toán', PAID: 'Đã thanh toán', EXPIRED: 'Thanh toán hết hạn', CANCELLED: 'Thanh toán đã hủy', REFUNDED: 'Đã hoàn tiền' } as const)[status];
  }

  canRequestReturn(order: Order, payment: CustomerOrderRow['payment']) {
    return order.status === 'COMPLETED' && payment?.status === 'PAID' && !order.returnStatus && !!order.deliveredAt && Date.now() <= new Date(order.deliveredAt).getTime() + 3 * 24 * 60 * 60 * 1000;
  }

  returnStatusLabel(status: NonNullable<Order['returnStatus']>) {
    return ({ REQUESTED: 'Chờ cửa hàng duyệt', APPROVED: 'Đã duyệt, chờ gửi hàng', REJECTED: 'Yêu cầu bị từ chối', RECEIVED: 'Đã nhận hàng, chờ hoàn tiền', REFUNDED: 'Đã hoàn tiền' } as const)[status];
  }

  openReturnForm(orderId: string) {
    this.returnFormOrderId.set(orderId);
    this.returnReason.set('');
    this.returnAccount.set('');
  }

  submitReturn(row: CustomerOrderRow) {
    if (this.returnBusy() || !this.returnReason().trim()) return;
    if (row.payment?.method === 'COD' && !this.returnAccount().trim()) {
      this.error.set('Cần thông tin tài khoản ngân hàng để nhận hoàn tiền COD.');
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
