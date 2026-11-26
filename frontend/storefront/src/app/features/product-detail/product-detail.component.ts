import { CurrencyPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MaterialArtworkComponent } from '../../../../../shared/material-artwork.component';
import { FIGMA_SAMPLE_NOTICE, FIGMA_STORE_PRODUCTS, StorefrontProduct } from '../../../../../shared/figma-store-data';
import { CartService } from '../../core/cart.service';

@Component({
  standalone: true,
  imports: [CurrencyPipe, MaterialArtworkComponent, RouterLink],
  template: `
    <p class="breadcrumb"><a routerLink="/">Vật liệu xây dựng</a><span aria-hidden="true">/</span><span>Chi tiết sản phẩm</span></p>
    @if (loading()) {
      <p class="notice" role="status">Đang tải thông tin sản phẩm…</p>
    } @else if (error()) {
      <div class="notice notice-error" role="alert">{{ error() }} <a routerLink="/">Quay lại danh mục</a></div>
      } @else if (product(); as item) {
      <section class="product-detail-layout">
        <div class="product-detail-visual"><app-material-artwork [kind]="item.kind ?? 'cement'" [decorative]="true" /></div>
        <div class="product-detail-content">
          <p class="product-code">MÃ SẢN PHẨM · {{ item.id }}</p>
          @if (item.brand) { <p class="store-product-brand">{{ item.brand }} · {{ item.category }}</p> }
          <h1>{{ item.name }}</h1>
          <p class="product-detail-price">{{ item.price | currency:'VND' }} <span>/ {{ item.unit }}</span></p>
          @if (usingSampleData()) { <p class="store-sample-notice" role="note">{{ sampleNotice }}</p> }
          <dl class="product-facts">
            @if (item.specification) { <div><dt>Quy cách</dt><dd>{{ item.specification }}</dd></div> }
            <div><dt>Đơn vị bán</dt><dd>{{ item.unit }}</dd></div>
            <div><dt>Mã sản phẩm</dt><dd>{{ item.id }}</dd></div>
            @if (item.stock !== undefined) { <div><dt>Tồn kho mẫu</dt><dd>{{ item.stock.toLocaleString('vi-VN') }} {{ item.unit }}</dd></div> }
          </dl>
          @if (item.application) { <h2>Ứng dụng tham khảo</h2><p>{{ item.application }} Tuân thủ hồ sơ thiết kế và hướng dẫn của nhà sản xuất.</p> }
          @if (item.storage) { <h2>Bảo quản</h2><p>{{ item.storage }}</p> }
          <div class="product-detail-actions"><button type="button" (click)="cart.add(item)">Thêm vào giỏ</button><a class="button button-secondary" routerLink="/cart">Xem giỏ hàng</a></div>
        </div>
      </section>
    }
  `,
})
export class ProductDetailComponent {
  readonly cart = inject(CartService);
  readonly product = signal<StorefrontProduct | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly usingSampleData = signal(false);
  readonly sampleNotice = FIGMA_SAMPLE_NOTICE;

  constructor() {
    const id = inject(ActivatedRoute).snapshot.paramMap.get('id');
    if (!id) { this.loading.set(false); this.error.set('Không tìm thấy sản phẩm.'); return; }
    inject(HttpClient).get<StorefrontProduct[]>('/api/products').subscribe({
      next: products => {
        const product = products.find(item => item.id === id);
        const metadataReady = !!product?.category && !!product.kind && !!product.brand && !!product.specification && product.stock !== undefined;
        if (product && metadataReady) {
          this.product.set(product);
          this.loading.set(false);
        } else {
          this.useSampleProduct(id);
        }
      },
      error: () => this.useSampleProduct(id),
    });
  }

  private useSampleProduct(id: string) {
    const product = FIGMA_STORE_PRODUCTS.find(item => item.id === id);
    this.loading.set(false);
    if (product) {
      this.product.set(product);
      this.usingSampleData.set(true);
      return;
    }
    this.error.set('Không tải được thông tin sản phẩm.');
  }
}
