import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  template: `
    <header class="page-heading">
      <h1>Khuyến mãi</h1>
      <p>Thông tin ưu đãi và giá niêm yết cho vật liệu công trình.</p>
    </header>
    <section class="promotion-empty">
      <span class="promotion-mark" aria-hidden="true">%</span>
      <p class="catalog-eyebrow">ƯU ĐÃI CỬA HÀNG</p>
      <h2>Giá minh bạch, an tâm xây dựng</h2>
      <p>Hiện chưa có chương trình khuyến mãi. Khám phá giá niêm yết cho các vật liệu của chúng tôi.</p>
      <a class="button" routerLink="/" fragment="featured-products">Xem sản phẩm <span aria-hidden="true">→</span></a>
    </section>
  `,
})
export class PromotionsComponent { }
