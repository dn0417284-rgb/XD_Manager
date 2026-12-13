import { CurrencyPipe } from '@angular/common';
import { Component, Input, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MaterialArtworkComponent } from '../../../../../shared/material-artwork.component';
import { Product } from '../../../../../shared/api';
import { CartService } from '../../core/cart.service';

@Component({
  selector: 'app-store-product-card',
  imports: [CurrencyPipe, MaterialArtworkComponent, RouterLink],
  templateUrl: './store-product-card.component.html',
  styleUrl: './store-product-card.component.css',
})
export class StoreProductCardComponent {
  @Input({ required: true }) product!: Product;

  private readonly cart = inject(CartService);
  private readonly router = inject(Router);
  readonly quantity = signal(1);
  get minimum() { return 1; }
  get maximum() { return Math.min(this.product.stock ?? 1000, 1000); }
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
    void this.router.navigate(['/checkout']);
  }
}
