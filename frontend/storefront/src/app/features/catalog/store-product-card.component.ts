import { CurrencyPipe } from '@angular/common';
import { Component, Input, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MaterialArtworkComponent } from '../../../../../shared/material-artwork.component';
import { StorefrontProduct } from '../../../../../shared/figma-store-data';
import { CartService } from '../../core/cart.service';

@Component({
  selector: 'app-store-product-card',
  imports: [CurrencyPipe, MaterialArtworkComponent, RouterLink],
  template: `
    <article class="store-product-card">
      <a class="store-product-visual" [routerLink]="['/product', product.id]" [attr.aria-label]="'Xem ' + product.name">
        @if (product.stock !== undefined) { <span class="store-stock-badge">{{ product.stock > 0 ? 'Còn hàng' : 'Hết hàng' }}</span> }
        <app-material-artwork [kind]="product.kind ?? 'cement'" [decorative]="true" />
      </a>
      <div class="store-product-content">
        <p class="store-product-meta">@if (product.category) { {{ product.category }} <span>/</span> } {{ product.id }}</p>
        @if (product.brand) { <p class="store-product-brand">{{ product.brand }}</p> }
        <h3><a [routerLink]="['/product', product.id]">{{ product.name }}</a></h3>
        <p class="store-product-price">{{ product.price | currency:'VND' }} <span>/ {{ product.unit }}</span></p>
        @if (product.specification) { <p class="store-product-spec">{{ product.specification }}</p> }
        @if (product.stock !== undefined) { <p class="store-product-stock"><span aria-hidden="true"></span>Tồn kho mẫu: {{ product.stock.toLocaleString('vi-VN') }} {{ product.unit }}</p> }
        <div class="store-product-quantity">
          <label [for]="'quantity-' + product.id">Số lượng ({{ product.unit }})</label>
          <div class="quantity-control">
            <button type="button" [disabled]="quantity() <= minimum" [attr.aria-label]="'Giảm số lượng ' + product.name" (click)="decrease()">−</button>
            <input [id]="'quantity-' + product.id" type="number" [min]="minimum" [max]="maximum" step="1" [value]="quantity()" [attr.aria-label]="'Số lượng ' + product.name" (input)="setQuantity($event)">
            <button type="button" [disabled]="quantity() >= maximum" [attr.aria-label]="'Tăng số lượng ' + product.name" (click)="increase()">+</button>
          </div>
        </div>
        <p class="store-product-subtotal"><span>Thành tiền</span><strong>{{ (product.price * quantity()) | currency:'VND' }}</strong></p>
        <div class="store-product-actions">
          <button type="button" class="button-secondary" [disabled]="!valid()" (click)="addToCart()">Thêm vào giỏ</button>
          <button type="button" [disabled]="!valid()" (click)="buyNow()">Mua ngay <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </article>
  `,
})
export class StoreProductCardComponent {
  @Input({ required: true }) product!: StorefrontProduct;

  private readonly cart = inject(CartService);
  private readonly router = inject(Router);
  readonly quantity = signal(1);
  get minimum() { return this.product.minimum ?? 1; }
  get maximum() { return this.product.stock ?? 1000; }
  readonly valid = computed(() => Number.isInteger(this.quantity()) && this.quantity() >= this.minimum && this.quantity() <= this.maximum);

  setQuantity(event: Event) {
    const value = Number((event.target as HTMLInputElement).value);
    this.quantity.set(Number.isFinite(value) ? value : 0);
  }

  decrease() { this.quantity.update(value => Math.max(this.minimum, value - 1)); }
  increase() { this.quantity.update(value => Math.min(this.maximum, value + 1)); }
  addToCart() { if (this.valid()) this.cart.add(this.product, this.quantity()); }
  buyNow() {
    if (!this.valid()) return;
    this.cart.add(this.product, this.quantity());
    void this.router.navigate(['/cart']);
  }
}
