import { CurrencyPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Order } from '../../../../../shared/api';
import { CartService } from '../../core/cart.service';

@Component({
  imports: [CurrencyPipe, RouterLink],
  template: `
    <section class="page-heading"><h1>Xác nhận đơn hàng</h1><p>Kiểm tra giỏ hàng trước khi gửi đơn.</p></section>
    @if (cart.count()) {
      <section class="surface checkout-panel">
        <div class="checkout-items">
          @for (item of cart.items(); track item.product.id) {
            <div class="checkout-item"><div><strong>{{ item.product.name }}</strong><p>{{ item.quantity }} {{ item.product.unit }} × {{ item.product.price | currency:'VND' }}</p></div><strong>{{ item.product.price * item.quantity | currency:'VND' }}</strong></div>
          }
        </div>
        <div class="checkout-total"><div><span>{{ cart.count() }} đơn vị hàng</span><strong>Tạm tính <span>{{ cart.total() | currency:'VND' }}</span></strong></div><p>Hệ thống sẽ dùng giá trong danh mục tại thời điểm đặt đơn.</p></div>
        <div class="checkout-actions"><a class="button button-secondary" routerLink="/cart">Quay lại giỏ hàng</a><button type="button" [disabled]="busy()" (click)="submit()">{{ busy() ? 'Đang gửi…' : 'Đặt hàng' }}</button></div>
      </section>
    } @else {
      <section class="empty-state store-checkout-empty"><h2>Giỏ hàng đang trống</h2><p>Thêm sản phẩm trước khi xác nhận đơn.</p><a routerLink="/" class="button">Xem sản phẩm</a></section>
    }
    @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
  `,
})
export class CheckoutComponent {
  readonly cart = inject(CartService);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal('');

  submit() {
    if (this.busy() || !this.cart.count()) return;
    this.error.set('');
    this.busy.set(true);
    const items = this.cart.items().map(item => ({ productId: item.product.id, quantity: item.quantity }));
    this.http.post<Order>('/api/orders', { items }).subscribe({
      next: order => {
        this.cart.clear();
        this.busy.set(false);
        void this.router.navigate(['/tracking', order.id]);
      },
      error: () => {
        this.error.set('Không đặt được hàng. Vui lòng thử lại.');
        this.busy.set(false);
      },
    });
  }
}
