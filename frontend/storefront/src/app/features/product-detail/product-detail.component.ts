import { CurrencyPipe } from "@angular/common";
import { Component, inject, signal } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { MaterialArtworkComponent } from "../../../../../shared/material-artwork.component";
import { Product } from "../../../../../shared/api";
import { apiErrorMessage } from "../../../../../shared/auth-state";
import { CartService } from "../../core/cart.service";
import { StorefrontApiService } from "../../core/storefront-api.service";
import { ProductReviewsComponent } from "../reviews/product-reviews.component";

@Component({
  standalone: true,
  imports: [CurrencyPipe, MaterialArtworkComponent, ProductReviewsComponent, RouterLink],
  templateUrl: './product-detail.component.html',
  styleUrl: './product-detail.component.css',
})
export class ProductDetailComponent {
  readonly cart = inject(CartService);
  readonly product = signal<Product | null>(null);
  readonly related = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly error = signal("");
  private readonly api = inject(StorefrontApiService);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get("id");
  readonly added = signal(false);
  readonly quantity = signal(1);

  constructor() {
    this.loadProduct();
  }

  loadProduct() {
    const id = this.id;
    this.error.set("");
    this.product.set(null);
    this.related.set([]);
    if (!id) {
      this.error.set("Không tìm thấy mã sản phẩm.");
      return;
    }
    this.loading.set(true);
    this.api.product(id).subscribe({
      next: (product) => {
        this.product.set(product);
        this.loading.set(false);
        this.loadRelated(product);
      },
      error: (error) => {
        this.error.set(
          apiErrorMessage(
            error,
            "Không lấy được thông tin sản phẩm từ danh mục.",
          ),
        );
        this.loading.set(false);
      },
    });
  }

  // Sản phẩm liên quan: tối đa 6 sản phẩm cùng danh mục, loại trừ sản phẩm đang xem.
  private loadRelated(product: Product) {
    this.related.set([]);
    if (!product.categoryId) return;
    this.api.products().subscribe({
      next: (items) =>
        this.related.set(
          items
            .filter(
              (item) =>
                item.categoryId === product.categoryId &&
                item.id !== product.id,
            )
            .slice(0, 6),
        ),
      error: () => this.related.set([]),
    });
  }

  addToCart(product: Product) {
    this.cart.add(product, this.quantity());
    this.added.set(true);
    window.setTimeout(() => this.added.set(false), 1800);
  }

  buyNow(product: Product) {
    this.cart.add(product, this.quantity());
    void this.router.navigate(["/checkout"]);
  }

  changeQuantity(delta: number, product?: Product) {
    this.quantity.update((value) =>
      Math.max(1, Math.min(product?.stock ?? 1000, value + delta)),
    );
  }
}
