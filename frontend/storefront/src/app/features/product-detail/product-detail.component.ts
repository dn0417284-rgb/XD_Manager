import { CurrencyPipe } from "@angular/common";
import { Component, inject, signal } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { catchError, forkJoin, of } from "rxjs";
import { MaterialArtworkComponent } from "../../../../../shared/material-artwork.component";
import { Order, Product } from "../../../../../shared/api";
import { apiErrorMessage, AuthState } from "../../../../../shared/auth-state";
import { CartService } from "../../core/cart.service";
import { readRecentSearches } from "../../core/search-history";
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
  readonly personal = signal<Product[]>([]);
  readonly loading = signal(true);
  readonly error = signal("");
  private readonly api = inject(StorefrontApiService);
  private readonly auth = inject(AuthState);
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
    this.personal.set([]);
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
        this.loadPersonalized();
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

  // Gợi ý cá nhân hóa: tổng hợp từ lịch sử đơn hàng, giỏ hàng hiện tại và từ khóa tìm gần đây.
  private loadPersonalized() {
    this.personal.set([]);
    const userId = this.auth.user()?.id ?? null;
    const keywords = readRecentSearches(userId).map((item) =>
      item.toLocaleLowerCase("vi"),
    );
    const cartIds = new Set(this.cart.items().map((item) => item.product.id));
    const orders$ = this.auth.hasRole("CUSTOMER")
      ? this.api.myOrders().pipe(catchError(() => of<Order[]>([])))
      : of<Order[]>([]);
    forkJoin({ products: this.api.products(), orders: orders$ }).subscribe({
      next: ({ products, orders }) =>
        this.personal.set(
          this.rankPersonalized(products, orders, keywords, cartIds),
        ),
      error: () => this.personal.set([]),
    });
  }

  private rankPersonalized(
    products: Product[],
    orders: Order[],
    keywords: string[],
    cartIds: Set<string>,
  ): Product[] {
    const orderCounts = new Map<string, number>();
    for (const order of orders)
      for (const item of order.items)
        orderCounts.set(
          item.productId,
          (orderCounts.get(item.productId) ?? 0) + item.quantity,
        );
    const currentId = this.product()?.id;
    return products
      .filter((item) => item.id !== currentId && item.stock !== 0)
      .map((item) => {
        const haystack = `${item.name} ${item.id} ${item.unit}`.toLocaleLowerCase("vi");
        const keywordHits = keywords.filter((keyword) => haystack.includes(keyword)).length;
        const cartHit = cartIds.has(item.id) ? 1 : 0;
        const ordered = Math.min(orderCounts.get(item.id) ?? 0, 5);
        return { item, score: keywordHits * 3 + cartHit * 2 + ordered };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
      .slice(0, 6)
      .map((entry) => entry.item);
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
