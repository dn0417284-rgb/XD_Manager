import { CurrencyPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaterialArtworkComponent } from '../../../../../shared/material-artwork.component';
import { CartService } from '../../core/cart.service';

@Component({
  imports: [CurrencyPipe, RouterLink, MaterialArtworkComponent],
  templateUrl: './cart.component.html',
  styleUrl: './cart.component.css',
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
