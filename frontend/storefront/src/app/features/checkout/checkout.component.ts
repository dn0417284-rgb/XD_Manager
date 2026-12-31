import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CustomerAddress } from '../../../../../shared/customer-api';
import { apiErrorMessage } from '../../../../../shared/auth-state';
import { CartService } from '../../core/cart.service';
import { StorefrontApiService } from '../../core/storefront-api.service';

@Component({
  imports: [CurrencyPipe, FormsModule, RouterLink],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.css',
})
export class CheckoutComponent {
  readonly cart = inject(CartService);
  private readonly api = inject(StorefrontApiService);
  private readonly router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly addresses = signal<CustomerAddress[]>([]);
  readonly loadingAddresses = signal(true);
  readonly selectedAddressId = signal('');
  readonly paymentMethod = signal<'MOMO' | 'COD'>('COD');
  readonly codQuota = signal<{ limit: number; used: number; remaining: number } | null>(null);
  readonly creatingAddress = signal(false);
  readonly savingAddress = signal(false);
  // Cảnh báo thân thiện khi khách chạm ngưỡng giới hạn 10 đơn COD/ngày.
  readonly codWarning = computed(() => {
    const quota = this.codQuota();
    if (!quota || quota.remaining > 1) return '';
    if (quota.remaining === 0) {
      return `Bạn đã dùng hết ${quota.limit} đơn thanh toán khi nhận hàng (COD) trong hôm nay. Vui lòng chọn thanh toán qua MoMo hoặc quay lại vào ngày mai.`;
    }
    return `Bạn đã dùng ${quota.used}/${quota.limit} đơn COD hôm nay, chỉ còn ${quota.remaining} đơn. Chuyển sang MoMo để đặt hàng không bị gián đoạn.`;
  });
  addressDraft = { recipient: '', phone: '', addressText: '', isDefault: false };

  constructor() { this.loadAddresses(); this.loadCodQuota(); }

  startAddress() { this.creatingAddress.set(true); this.addressDraft = { recipient: '', phone: '', addressText: '', isDefault: this.addresses().length === 0 }; }

  saveAddress() {
    this.error.set(''); this.savingAddress.set(true);
    this.api.createAddress(this.addressDraft).subscribe({
      next: response => {
        this.savingAddress.set(false); this.creatingAddress.set(false);
        const address = response.data;
        this.addresses.update(current => [address, ...current.filter(item => item.id !== address.id)]);
        this.selectedAddressId.set(address.id);
      },
      error: error => { this.savingAddress.set(false); this.error.set(apiErrorMessage(error, 'Không lưu được địa chỉ.')); },
    });
  }

  submit() {
    if (this.busy() || !this.cart.count() || !this.selectedAddressId()) return;
    this.error.set(''); this.busy.set(true);
    const items = this.cart.items().map(item => ({ productId: item.product.id, quantity: item.quantity }));
    this.api.createOrder(items, this.selectedAddressId(), this.paymentMethod()).subscribe({
      next: order => {
        if (!order?.id) { this.error.set('Sales chưa trả về mã đơn hàng. Giỏ hàng vẫn được giữ lại để thử lại.'); this.busy.set(false); return; }
        this.cart.clear().subscribe({ complete: () => this.finishOrder(order) });
      },
      error: error => { this.error.set(apiErrorMessage(error, 'Không đặt được hàng. Giỏ hàng vẫn được giữ lại để bạn thử lại.')); this.busy.set(false); },
    });
  }

  private finishOrder(order: import('../../../../../shared/api').Order) {
    this.busy.set(false);
    if (order.paymentMethod === 'MOMO' && order.checkoutUrl) { window.location.assign(order.checkoutUrl); return; }
    if (order.paymentMethod === 'MOMO') {
      void this.router.navigate(['/payment-result'], { queryParams: { salesOrderId: order.id } });
      return;
    }
    void this.router.navigate(['/my-orders']);
  }

  private loadCodQuota() {
    this.api.codQuota().subscribe({
      next: (quota) => this.codQuota.set(quota),
      error: () => this.codQuota.set(null),
    });
  }

  private loadAddresses() {
    this.loadingAddresses.set(true);
    this.api.addresses().subscribe({
      next: ({ data }) => {
        this.addresses.set(data);
        this.selectedAddressId.set(data.find(address => address.isDefault)?.id ?? data[0]?.id ?? '');
        this.loadingAddresses.set(false);
      },
      error: error => { this.loadingAddresses.set(false); this.error.set(apiErrorMessage(error, 'Không tải được địa chỉ nhận hàng.')); },
    });
  }
}
