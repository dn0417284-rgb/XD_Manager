import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../../../../shared/auth-state';
import { StorefrontApiService } from '../../core/storefront-api.service';

@Component({
  standalone: true,
  imports: [RouterLink],
  templateUrl: './gateway.component.html',
  styleUrl: './gateway.component.css',
})
export class GatewayComponent {
  private readonly api = inject(StorefrontApiService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly orderId = this.params.get('orderId') ?? '';
  private readonly requestId = this.params.get('requestId') ?? '';
  private readonly amount = Number(this.params.get('amount'));
  readonly total = this.amount.toLocaleString('vi-VN') + ' ₫';
  readonly attemptId = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  constructor() {
    const invalid = 'Phiên không hợp lệ hoặc đã kết thúc. Vui lòng kiểm tra đơn hàng.';
    if (!this.orderId || !this.requestId || !Number.isSafeInteger(this.amount)) {
      this.error.set(invalid);
      return;
    }
    this.api.payment(this.orderId).subscribe({
      next: payment => {
        const attempt = payment.attempts?.find(a => a.requestId === this.requestId &&
          a.status === 'PENDING' && a.payUrl?.startsWith('/momo-sandbox-gateway?'));
        if (!attempt || payment.status !== 'PENDING' || payment.amount !== this.amount) {
          this.error.set(invalid);
          return;
        }
        this.attemptId.set(attempt.id);
      },
      error: e => this.error.set(apiErrorMessage(e, 'Không thể kiểm tra phiên thanh toán.')),
    });
  }

  finish(resultCode: 0 | 1006) {
    if (!this.attemptId() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.sandboxResult(this.attemptId(), {
      orderId: this.orderId, requestId: this.requestId, amount: this.amount, resultCode,
    }).subscribe({
      next: () => void this.router.navigate(['/payment-result'], {
        queryParams: { orderId: this.orderId, resultCode }, replaceUrl: true,
      }),
      error: e => {
        this.error.set(apiErrorMessage(e, 'Chưa xác nhận được giao dịch. Vui lòng thử lại.'));
        this.busy.set(false);
      },
    });
  }
}
