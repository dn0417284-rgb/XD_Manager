import { paymentStatusLabel } from '../../../../../shared/status-labels';
import { Component, inject, signal } from '@angular/core';
import { RouterLink, ActivatedRoute } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { apiErrorMessage } from '../../../../../shared/auth-state';
import { StorefrontApiService } from '../../core/storefront-api.service';

interface PaymentResult {
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';
  method: 'MOMO' | 'COD';
  attempts?: { status: string; payUrl?: string | null }[];
}

@Component({
  standalone: true,
  imports: [RouterLink],
  templateUrl: './payment-result.component.html',
  styleUrl: './payment-result.component.css',
})
export class PaymentResultComponent {
  private readonly api = inject(StorefrontApiService);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly salesOrderId = this.params.get('salesOrderId') ?? this.params.get('orderId') ?? '';
  readonly payment = signal<PaymentResult | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  constructor() { if (this.salesOrderId) this.refresh(); }

  heading() {
    const status = this.payment()?.status;
    if (status === 'EXPIRED' && this.params.get('resultCode') === '1006') return 'Đã hủy giao dịch';
    return status ? paymentStatusLabel(status) : 'Đang xác nhận thanh toán';
  }

  description(payment: PaymentResult) {
    if (payment.status === 'PAID' && payment.attempts?.some(a => a.status === 'SUCCEEDED' && a.payUrl?.startsWith('/momo-sandbox-gateway?'))) {
      return 'Đã xác nhận thanh toán mô phỏng. Không phát sinh giao dịch tiền thật.';
    }
    if (payment.status === 'PAID') return 'Cửa hàng đã nhận được xác nhận thanh toán.';
    if (payment.status === 'REFUNDED') return 'MoMo đã xác nhận hoàn tiền cho giao dịch này.';
    if (payment.status === 'EXPIRED') return 'Yêu cầu thanh toán đã hết hạn. Bạn có thể tạo phiên MoMo mới để thanh toán đơn này.';
    if (payment.status === 'CANCELLED') return 'Thanh toán cho đơn này đã bị hủy.';
    return 'MoMo có thể cần thêm thời gian để gửi xác nhận. Bạn có thể kiểm tra lại sau.';
  }

  refresh() {
    if (!this.salesOrderId || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.api.payment(this.salesOrderId).pipe(
      switchMap(payment => {
        // The redirect only triggers verification. Payment checks the provider before crediting the order.
        if (payment.status !== 'PENDING' || payment.method !== 'MOMO' || this.params.get('resultCode') !== '0') {
          return of(payment);
        }
        const returnedId = this.params.get('orderId');
        const attempt = payment.attempts?.find(a =>
          (!returnedId || a.id === returnedId) && ['CREATING', 'PENDING', 'UNKNOWN'].includes(a.status));
        if (!attempt) return of(payment);
        return this.api.queryPaymentAttempt(attempt.id).pipe(
          catchError(() => of(null)), // IPN may have arrived while the query was in flight.
          switchMap(() => this.api.payment(this.salesOrderId)),
        );
      }),
    ).subscribe({
      next: (payment) => { this.payment.set(payment); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(apiErrorMessage(error, 'Không lấy được trạng thái thanh toán.')); this.loading.set(false); },
    });
  }

  retryPayment() {
    if (!this.salesOrderId || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.api.retryPayment(this.salesOrderId).subscribe({
      next: result => {
        if (result.paymentUrl) {
          window.location.assign(result.paymentUrl);
          return;
        }
        this.loading.set(false);
        this.refresh();
      },
      error: (error: unknown) => {
        this.error.set(apiErrorMessage(error, 'Không tạo được phiên thanh toán mới.'));
        this.loading.set(false);
      },
    });
  }
}
