import { CurrencyPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Order } from '../../../../../shared/api';

@Component({
  imports: [CurrencyPipe],
  template: `
    <div class="tracking-page">
      <section class="page-heading tracking-page-heading"><h1>Tra cứu đơn hàng</h1><p>Nhập mã đơn để xem thông tin đơn hàng.</p></section>
      <form class="surface tracking-form" (submit)="$event.preventDefault(); lookup(code.value)">
        <label for="code">Mã đơn hàng</label>
        <div class="tracking-controls">
          <div class="tracking-input-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input #code id="code" type="text" [value]="initialCode" required></div>
          <button type="submit" [disabled]="busy()">{{ busy() ? 'Đang tra cứu…' : 'Tra cứu đơn' }} <span aria-hidden="true">→</span></button>
        </div>
      </form>
    @if (busy()) { <p class="notice" role="status">Đang tra cứu đơn hàng…</p> }
    @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
    @if (order(); as result) {
      <article class="card tracking-result">
        <div class="tracking-result-heading"><div><p class="product-code">MÃ ĐƠN</p><h2>{{ result.id }}</h2></div><span class="status-label status-label-active">Đã tiếp nhận</span></div>
        <ul>@for (item of result.items; track item.productId) { <li><span>{{ item.name }} × {{ item.quantity }}</span><span>{{ item.unitPrice * item.quantity | currency:'VND' }}</span></li> }</ul>
        <p class="tracking-total">Tổng tiền <strong>{{ result.total | currency:'VND' }}</strong></p>
      </article>
    }
  `,
})
export class TrackingComponent {
  private readonly http = inject(HttpClient);
  readonly initialCode = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  readonly order = signal<Order | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);

  constructor() {
    if (this.initialCode) this.lookup(this.initialCode);
  }

  lookup(code: string) {
    if (this.busy() || !code.trim()) return;
    this.order.set(null);
    this.error.set('');
    this.busy.set(true);
    this.http.get<Order>('/api/orders/' + encodeURIComponent(code.trim())).subscribe({
      next: order => {
        this.order.set(order);
        this.busy.set(false);
      },
      error: response => {
        this.error.set(response.status === 404 ? 'Không tìm thấy đơn hàng.' : 'Không tra cứu được đơn hàng.');
        this.busy.set(false);
      },
    });
  }
}
