import { Component, computed, effect, inject, signal } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { MaterialArtworkComponent } from "../../../../../shared/material-artwork.component";
import { Product } from "../../../../../shared/api";
import { apiErrorMessage as getApiErrorMessage } from "../../../../../shared/auth-state";
import { MaterialKind } from "../../../../../shared/figma-store-data";
import { StorefrontApiService } from "../../core/storefront-api.service";
import { StoreProductCardComponent } from "./store-product-card.component";

interface ProductCategory {
  name: string;
  kind: MaterialKind;
  products: Product[];
}

@Component({
  imports: [MaterialArtworkComponent, RouterLink, StoreProductCardComponent],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.css',
})
export class CatalogComponent {
  readonly products = signal<Product[] | null>(null);
  readonly error = signal("");
  readonly query = signal("");
  readonly selectedCategory = signal("");
  readonly categories = computed<ProductCategory[]>(() => {
    const groups = new Map<string, ProductCategory>();
    for (const product of this.products() ?? []) {
      if (!product.category || !product.kind) continue;
      const group = groups.get(product.category) ?? {
        name: product.category,
        kind: product.kind,
        products: [],
      };
      group.products.push(product);
      groups.set(product.category, group);
    }
    return [...groups.values()];
  });
  readonly visibleProducts = computed(() => {
    const query = this.query().trim().toLocaleLowerCase("vi");
    return (this.products() ?? []).filter((product) => {
      const matchesCategory =
        !this.selectedCategory() ||
        product.category === this.selectedCategory();
      const matchesQuery =
        !query ||
        `${product.name} ${product.id} ${product.unit}`
          .toLocaleLowerCase("vi")
          .includes(query);
      return matchesCategory && matchesQuery;
    });
  });

  private readonly api = inject(StorefrontApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly recordedDemands = new Set<string>();

  constructor() {
    this.route.queryParamMap.subscribe((params) =>
      this.query.set(params.get("q") ?? ""),
    );
    this.loadProducts();
    // Ghi nhận từ khóa khi khách tìm mà danh mục không có sản phẩm nào khớp.
    effect(() => {
      if (!this.products()) return;
      const keyword = this.query().trim();
      if (keyword && this.visibleProducts().length === 0) this.recordDemand(keyword);
    });
  }

  private recordDemand(keyword: string) {
    const key = keyword.toLocaleLowerCase("vi");
    if (this.recordedDemands.has(key)) return;
    this.recordedDemands.add(key);
    this.api.recordDemand(keyword).subscribe({
      error: () => this.recordedDemands.delete(key),
    });
  }

  loadProducts() {
    this.error.set("");
    this.products.set(null);
    this.api.products().subscribe({
      next: (products) => {
        this.products.set(products);
        this.api.inventoryAvailability().subscribe({
          next: (balances) => {
            const availableById = new Map(balances.map((balance) => [balance.productId, Number(balance.available)]));
            this.products.update((current) => current?.map((product) => ({ ...product, stock: availableById.get(product.id) ?? 0 })) ?? current);
          },
        });
      },
      error: (error) =>
        this.error.set(
          getApiErrorMessage(
            error,
            "Không lấy được danh mục sản phẩm từ máy chủ.",
          ),
        ),
    });
  }

  selectCategory(category: string) {
    this.selectedCategory.set(category);
    document
      .getElementById("featured-products")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  clearFilters() {
    this.selectedCategory.set("");
    this.query.set("");
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: null },
      queryParamsHandling: "merge",
      replaceUrl: true,
      fragment: "featured-products",
    });
  }
}
