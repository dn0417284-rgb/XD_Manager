import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartService } from '../../core/cart.service';

@Component({
  imports: [CurrencyPipe, RouterLink],
  template: `
    <section class="page-heading"><h1>Giỏ hàng</h1><p>Kiểm tra số lượng và tạm tính trước khi tiếp tục.</p></section>
    @if (cart.count()) {
      <section class="surface cart-surface">
        <div class="table-wrap"><table>
          <thead><tr><th scope="col">Sản phẩm</th><th scope="col">Số lượng</th><th scope="col">Thành tiền</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>
            @for (item of cart.items(); track item.product.id) {
              <tr>
                <td><strong>{{ item.product.name }}</strong><small class="product-code">{{ item.product.id }} · {{ item.product.price | currency:'VND' }} / {{ item.product.unit }}</small></td>
                <td><input #quantity type="number" min="1" max="1000" [attr.aria-label]="'Số lượng ' + item.product.name"
                           [value]="item.quantity" (change)="updateQuantity(item.product.id, quantity, item.quantity)"></td>
                <td><strong>{{ item.product.price * item.quantity | currency:'VND' }}</strong></td>
                <td><button class="button-quiet" type="button" (click)="cart.remove(item.product.id)">Xóa</button></td>
              </tr>
            }
          </tbody>
        </table></div>
        <div class="cart-summary"><span>Tạm tính</span><strong>{{ cart.total() | currency:'VND' }}</strong><a class="button" routerLink="/checkout">Đến bước xác nhận</a></div>
      </section>
    } @else {
      <section class="empty-state store-cart-empty"><h2>Giỏ hàng đang trống</h2><p>Chọn sản phẩm trong danh mục để bắt đầu đơn hàng.</p><a class="button" routerLink="/">Xem sản phẩm</a></section>
    }
  `,
})
export class CartComponent {
  readonly cart = inject(CartService);

  updateQuantity(id: string, input: HTMLInputElement, previous: number) {
    if (!input.checkValidity() || !input.value) {
      input.value = String(previous);
      return;
    }
    this.cart.setQuantity(id, input.valueAsNumber);
  }
}
