import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Order, Shipment, ShipmentStatus } from '../../../../../shared/api';
import { apiErrorMessage } from '../../../../../shared/auth-state';
import { StorefrontApiService } from '../../core/storefront-api.service';

@Component({
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './tracking.component.html',
  styleUrl: './tracking.component.css',
})
export class TrackingComponent {
  private readonly api = inject(StorefrontApiService);
  readonly initialCode = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  readonly order = signal<Order | null>(null);
  readonly shipment = signal<Shipment | null>(null);
  readonly payment = signal<{ status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED'; method: 'MOMO' | 'COD' } | null>(null);
  readonly error = signal('');
  readonly shipmentError = signal('');
  readonly cancelError = signal('');
  readonly busy = signal(false);
  readonly cancelling = signal(false);
  readonly paymentLoading = signal(false);
  readonly refundAccount = signal('');
  readonly copied = signal(false);

  constructor() {
    if (this.initialCode) this.lookup(this.initialCode);
  }

  statusLabel(status: Order['status']) {
    return ({ PREPARING: 'Đang chuẩn bị', SHIPPING: 'Đang giao', COMPLETED: 'Hoàn thành', CANCELLED: 'Đã hủy', CANCELLATION_REQUESTED: 'Chờ xác nhận hủy', REFUNDED: 'Đã hoàn tiền', RETURNED: 'Hàng đã hoàn về kho' } as const)[status];
  }

  statusClass(status: Order['status']) {
    return status === 'CANCELLED' ? 'status-label status-label-cancelled' : status === 'CANCELLATION_REQUESTED' ? 'status-label status-label-cancel-requested' : status === 'REFUNDED' || status === 'COMPLETED' || status === 'RETURNED' ? 'status-label status-label-complete' : 'status-label status-label-active';
  }

  shipmentStatusLabel(status: ShipmentStatus) {
    return ({ READY_TO_PICK: 'Chờ lấy hàng', PICKED: 'Đã lấy hàng', DELIVERING: 'Đang giao', DELIVERY_FAILED: 'Giao thất bại', RETURNING: 'Đang hoàn về kho', RETURNED: 'Đã về kho', DELIVERED: 'Hoàn tất đơn' } as const)[status];
  }

  shipmentStatusClass(status: ShipmentStatus) {
    return ['DELIVERED', 'RETURNED'].includes(status) ? 'status-label status-label-complete' : 'status-label status-label-active';
  }

  lookup(code: string) {
    if (this.busy() || !code.trim()) return;
    this.order.set(null);
    this.shipment.set(null);
    this.payment.set(null);
    this.refundAccount.set('');
    this.shipmentError.set('');
    this.error.set('');
    this.busy.set(true);
    this.api.order(code.trim()).subscribe({
      next: order => this.loadShipment(order),
      error: () => this.api.shipmentByTrackingCode(code.trim()).subscribe({
        next: shipment => this.api.order(shipment.salesOrderId).subscribe({
          next: order => { this.order.set(order); this.shipment.set(shipment); this.busy.set(false); },
          error: error => { this.error.set(apiErrorMessage(error, 'Không tra cứu được đơn hàng.')); this.busy.set(false); },
        }),
        error: error => { this.error.set(apiErrorMessage(error, 'Không tìm thấy đơn hàng hoặc mã vận đơn trong tài khoản này.')); this.busy.set(false); },
      }),
    });
  }

  private loadShipment(order: Order) {
    this.order.set(order);
    this.cancelError.set('');
    this.paymentLoading.set(true);
    this.api.payment(order.id).subscribe({
      next: payment => { this.payment.set(payment); this.paymentLoading.set(false); },
      error: () => { this.payment.set(null); this.paymentLoading.set(false); },
    });
    if (order.status === 'PREPARING' || order.status === 'CANCELLED' || order.status === 'CANCELLATION_REQUESTED' || order.status === 'REFUNDED' || order.status === 'RETURNED') {
      this.busy.set(false);
      return;
    }
    if (order.shipment) this.shipment.set({ id: '', salesOrderId: order.id, ...order.shipment, createdAt: order.createdAt, updatedAt: order.createdAt });
    this.api.shipmentByOrder(order.id).subscribe({
      next: shipment => { this.shipment.set(shipment); this.busy.set(false); },
      error: error => { this.shipmentError.set(apiErrorMessage(error, 'Chưa có thông tin vận chuyển cho đơn này.')); this.busy.set(false); },
    });
  }

  cancelOrder(order: Order) {
    if (this.cancelling() || (order.status !== 'PREPARING' && !(order.status === 'SHIPPING' && this.shipment()?.status === 'READY_TO_PICK'))) return;
    const refundAccount = this.refundAccount().trim();
    if (this.payment()?.method === 'MOMO' && this.payment()?.status === 'PAID' && !refundAccount) {
      this.cancelError.set('Vui lòng nhập ngân hàng, số tài khoản và tên chủ tài khoản để nhận tiền hoàn.');
      return;
    }
    this.cancelling.set(true);
    this.cancelError.set('');
    this.api.cancelOrder(order.id, refundAccount || undefined).subscribe({
      next: updated => {
        this.order.set(updated);
        this.shipment.set(null);
        this.shipmentError.set('');
        this.cancelling.set(false);
      },
      error: error => {
        this.cancelError.set(apiErrorMessage(error, 'Không hủy được đơn hàng.'));
        this.cancelling.set(false);
      },
    });
  }

  refresh(order: Order) {
    this.lookup(order.id);
  }

  async copyCode(code: string) {
    try { await navigator.clipboard.writeText(code); this.copied.set(true); window.setTimeout(() => this.copied.set(false), 1800); } catch { this.error.set('Không sao chép được mã đơn trên thiết bị này.'); }
  }
}
