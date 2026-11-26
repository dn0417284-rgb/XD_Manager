import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MaterialArtworkComponent } from '../../../../../shared/material-artwork.component';
import { FIGMA_SAMPLE_NOTICE, FIGMA_STORE_PRODUCTS, MaterialKind, StorefrontProduct } from '../../../../../shared/figma-store-data';
import { CartService } from '../../core/cart.service';
import { StoreProductCardComponent } from './store-product-card.component';

interface ProductCategory {
  name: string;
  kind: MaterialKind;
  products: StorefrontProduct[];
}

@Component({
  imports: [MaterialArtworkComponent, RouterLink, StoreProductCardComponent],
  template: `
    <section class="storefront-feature" aria-label="Khám phá vật liệu">
      <aside class="storefront-category-rail">
        <p class="store-hero-label">CHỌN THEO DANH MỤC</p>
        <div class="storefront-category-list">
          @for (category of categories(); track category.name) {
            <button type="button" [class.selected]="selectedCategory() === category.name" (click)="selectCategory(category.name)">
              @switch (category.kind) {
                @case ('cement') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5v10l-10 5L2 17V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5"/></svg> }
                @case ('steel') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6z"/><path d="m8 12 3 3 5-6"/></svg> }
                @default { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h9l10 10-9 9L3 12z"/><circle cx="8" cy="8" r="1"/></svg> }
              }
              <span>{{ category.name }}</span><svg class="category-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
            </button>
          }
          @if (!categories().length) {
            <p class="storefront-category-empty">Nhóm danh mục sẽ hiển thị cùng dữ liệu sản phẩm.</p>
          }
        </div>
        <div class="storefront-rail-footer">
          <p>Bạn cần chọn đúng vật liệu?</p>
          <a routerLink="/chat">Mở chat tư vấn <span aria-hidden="true">→</span></a>
        </div>
      </aside>

      <div class="store-hero-copy">
        <p class="store-hero-label">TỪ NỀN MÓNG ĐẾN TƯƠNG LAI</p>
        <h1 id="store-title">Vật liệu vững chắc.<br>Công trình bền lâu.</h1>
        <p>Chọn xi măng, sắt thép và gạch xây.<br>Rõ quy cách, rõ đơn giá, chủ động số lượng.</p>
        <a class="button" routerLink="/" fragment="featured-products">Chọn mua vật liệu <span aria-hidden="true">→</span></a>
        <div class="store-hero-illustration" aria-hidden="true">
          <app-material-artwork class="hero-cement-art" kind="cement" [hero]="true" [decorative]="true" />
          <app-material-artwork class="hero-brick-art" kind="brick" [hero]="true" [decorative]="true" />
          <span>XD / BUILD BETTER</span>
        </div>
      </div>

      <aside class="store-hero-summary">
        <div>
          <span class="summary-mark" aria-hidden="true">XD</span>
          <p class="store-hero-label">CHỦ ĐỘNG CHI PHÍ</p>
          <h2>Chọn đủ vật liệu.<br>Dễ tính ngân sách.</h2>
          <p>Điều chỉnh số lượng, xem tạm tính và chuẩn bị đơn hàng cho công trình.</p>
        </div>
        <a class="button button-secondary" routerLink="/" fragment="featured-products">{{ cart.count() ? 'Xem giỏ hàng' : 'Bắt đầu chọn mua' }} <span aria-hidden="true">→</span></a>
      </aside>
    </section>

    <section class="store-benefits" aria-label="Thông tin mua hàng">
      <div><span class="benefit-index"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h9l10 10-9 9L3 12z"/><circle cx="8" cy="8" r="1"/></svg></span><p>Đơn giá minh bạch</p><small>Rõ giá theo bao, cây, viên</small></div>
      <div><span class="benefit-index"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5v10l-10 5L2 17V7zM2 7l10 5 10-5M12 12v10M7 4.5l10 5"/></svg></span><p>Thông số rõ ràng</p><small>Thương hiệu và quy cách</small></div>
      <div><span class="benefit-index"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 3h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg></span><p>Linh hoạt số lượng</p><small>Tạm tính ngay khi chọn</small></div>
      <div><span class="benefit-index"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5ZM7 10h10M7 14h6"/></svg></span><p>Kênh chat hỗ trợ</p><small>Chuẩn bị câu hỏi dễ dàng</small></div>
    </section>

    <section class="store-home-section" id="materials-categories">
      <div class="store-section-heading">
        <div><p class="catalog-eyebrow">TÌM ĐÚNG THỨ BẠN CẦN</p><h2>Danh mục vật liệu</h2></div>
        <span>Từ kết cấu đến xây thô</span>
      </div>
      <div class="store-category-cards">
        @for (category of categories(); track category.name) {
          <button class="store-category-card" type="button" (click)="selectCategory(category.name)">
            <span class="store-category-art"><app-material-artwork [kind]="category.kind" [decorative]="true" /></span>
            <span class="store-category-name">{{ category.name }}</span>
            <small>{{ category.products.length }} sản phẩm</small>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
          </button>
        }
        @if (!categories().length) { <p class="storefront-category-empty">Chưa có nhóm danh mục từ dữ liệu sản phẩm.</p> }
      </div>
    </section>

    <section class="store-home-section store-featured-section" id="featured-products">
      <div class="store-section-heading">
        <div><p class="catalog-eyebrow">LỰA CHỌN CHO BẠN</p><h2>Vật liệu nổi bật</h2></div>
        <a class="button button-secondary" routerLink="/" fragment="materials-categories">Xem tất cả <span aria-hidden="true">→</span></a>
      </div>
      @if (usingSampleData()) { <p class="store-sample-notice" role="note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5v10l-10 5L2 17V7zM2 7l10 5 10-5M12 12v10"/></svg>{{ sampleNotice }}</p> }
      @if (selectedCategory()) {
        <div class="store-filter-status"><span>Danh mục: <strong>{{ selectedCategory() }}</strong></span><button type="button" (click)="clearCategory()">Xóa lọc</button></div>
      }
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @else if (!products()) { <p class="notice" role="status">Đang tải danh mục…</p> }
      @else if (!visibleProducts().length) { <div class="empty-state"><h2>Chưa có sản phẩm phù hợp</h2><p>Thử chọn danh mục khác hoặc xóa bộ lọc.</p><button type="button" class="button button-secondary" (click)="clearCategory()">Xóa bộ lọc</button></div> }
      @else { <div class="store-product-grid">@for (product of visibleProducts(); track product.id) { <app-store-product-card [product]="product" /> }</div> }
    </section>

    <section class="store-buy-steps">
      <div class="store-buy-steps-intro"><p class="catalog-eyebrow">MUA HÀNG DỄ DÀNG</p><h2>Chuẩn bị cho công trình,<br>chỉ trong 3 bước.</h2><a routerLink="/" fragment="materials-categories">Khám phá danh mục <span aria-hidden="true">→</span></a></div>
      <div class="store-buy-steps-list">
        <article><span>01</span><h3>Chọn vật liệu</h3><p>Xem thương hiệu, quy cách và đơn vị bán.</p></article>
        <article><span>02</span><h3>Chọn số lượng</h3><p>Kiểm tra tạm tính trong giỏ hàng.</p></article>
        <article><span>03</span><h3>Tạo đơn thử</h3><p>Nhập địa chỉ nhận và lưu trên trình duyệt.</p></article>
      </div>
    </section>
  `,
})
export class CatalogComponent {
  readonly cart = inject(CartService);
  readonly sampleNotice = FIGMA_SAMPLE_NOTICE;
  readonly products = signal<StorefrontProduct[] | null>(null);
  readonly error = signal('');
  readonly usingSampleData = signal(false);
  readonly query = signal('');
  readonly selectedCategory = signal('');
  readonly categories = computed<ProductCategory[]>(() => {
    const groups = new Map<string, ProductCategory>();
    for (const product of this.products() ?? []) {
      if (!product.category || !product.kind) continue;
      const group = groups.get(product.category) ?? { name: product.category, kind: product.kind, products: [] };
      group.products.push(product);
      groups.set(product.category, group);
    }
    return [...groups.values()];
  });
  readonly visibleProducts = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('vi');
    return (this.products() ?? []).filter(product => {
      const matchesCategory = !this.selectedCategory() || product.category === this.selectedCategory();
      const matchesQuery = !query || `${product.name} ${product.id} ${product.unit}`.toLocaleLowerCase('vi').includes(query);
      return matchesCategory && matchesQuery;
    });
  });

  constructor() {
    inject(ActivatedRoute).queryParamMap.subscribe(params => this.query.set(params.get('q') ?? ''));
    inject(HttpClient).get<StorefrontProduct[]>('/api/products').subscribe({
      next: products => {
        const catalogMetadataReady = products.length > 0 && products.every(product => !!product.category && !!product.kind && !!product.brand && !!product.specification && product.stock !== undefined);
        this.useFigmaData(!catalogMetadataReady, products);
      },
      error: () => this.useFigmaData(true),
    });
  }

  private useFigmaData(useSampleData: boolean, products: StorefrontProduct[] = []) {
    this.usingSampleData.set(useSampleData);
    this.products.set(useSampleData ? FIGMA_STORE_PRODUCTS : products);
  }

  selectCategory(category: string) {
    this.selectedCategory.set(category);
    document.getElementById('featured-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  clearCategory() { this.selectedCategory.set(''); }
}
