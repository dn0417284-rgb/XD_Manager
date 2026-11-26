import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartService } from './core/cart.service';
import { AuthState } from '../../../shared/auth-state';

@Component({
  selector: 'app-root',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <a class="skip-link" href="#main-content">Đến nội dung chính</a>
    <div class="store-shell min-h-screen bg-canvas text-ink">
      @if (!isAuthRoute) {
      <header class="site-header">
        <a class="site-brand" routerLink="/" aria-label="XD Manager, trang chủ"><span class="brand-symbol">XD.</span><span>XD MANAGER <small>VẬT LIỆU XÂY DỰNG</small></span></a>
        <form class="store-search" role="search" (ngSubmit)="submitSearch()">
          <label class="sr-only" for="storeSearch">Tìm sản phẩm</label>
          <input id="storeSearch" name="search" [(ngModel)]="searchText" placeholder="Tìm xi măng, thép, gạch xây…">
          <button type="submit" style="background: none; border: none"><svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button>
        </form>
        <div class="header-user store-user">
          @if (auth.user(); as user) {
            <div class="store-account-cluster">
              <a class="store-account" routerLink="/account"><span class="store-avatar" aria-hidden="true">{{ user.displayName.slice(0, 1).toUpperCase() }}</span><span><strong>{{ user.displayName }}</strong><small>Tài khoản của tôi</small></span></a>
              <span class="store-account-divider" aria-hidden="true"></span>
              <button class="store-header-logout" type="button" (click)="logout()">Đăng xuất</button>
            </div>
            <a class="store-cart-link" routerLink="/cart" aria-label="Giỏ hàng">Giỏ hàng <span class="nav-count">{{ cart.count() }}</span></a>
          } @else {
            <a class="account-shortcut" routerLink="/login"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/></svg>Đăng nhập</a>
            <a class="store-cart-link" routerLink="/cart"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 3h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>Giỏ hàng <span class="nav-count">{{ cart.count() }}</span></a>
          }
        </div>
      </header>
      <nav class="store-nav" aria-label="Điều hướng cửa hàng">
        <a class="store-nav-categories" routerLink="/" fragment="materials-categories"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 2 10 5v10l-10 5L2 17V7zM2 7l10 5 10-5M12 12v10"/></svg>Danh mục vật liệu</a>
        <div class="store-nav-links">
          <a routerLink="/" [class.active]="isHomeActive">Trang chủ</a>
          <a routerLink="/" fragment="featured-products" [class.active]="isProductsActive">Sản phẩm</a>
          <a routerLink="/promotions" routerLinkActive="active">Khuyến mãi</a>
          <a routerLink="/tracking" routerLinkActive="active">Tra cứu đơn</a>
          <a routerLink="/chat" routerLinkActive="active">Liên hệ</a>
        </div>
      </nav>
      }
      <main id="main-content" class="store-main mx-auto w-full"><router-outlet (activate)="onRouteActivate()" /></main>
      @if (!isAuthRoute) {

      @if (showChatConsult() && isStoreHomeRoute) {
        <aside class="store-chat-end-cta" aria-label="Tư vấn mua hàng">
          <div><strong>Cần tư vấn về vật liệu?</strong><p>Liên hệ đội ngũ XD Manager để được hỗ trợ.</p></div>
          <a routerLink="/chat">Chat tư vấn <span aria-hidden="true">→</span></a>
        </aside>
      }
      <a class="store-chat-float" routerLink="/chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5ZM7 10h10M7 14h6"/></svg>Chat tư vấn</a>
      <footer class="store-footer">
        <div class="store-footer-grid">
          <section class="store-footer-brand"><div class="store-footer-logo"><span class="brand-symbol">XD.</span><strong>XD MANAGER</strong></div><p>Vật liệu tốt cho những công trình bền vững.</p><small>© XD Manager • Thiết kế giao diện cửa hàng</small></section>
          <section><h2>CỬA HÀNG</h2><a routerLink="/" fragment="featured-products">Danh mục sản phẩm</a><a routerLink="/promotions">Khuyến mãi</a><a routerLink="/tracking">Tra cứu đơn hàng</a><a routerLink="/chat">Liên hệ tư vấn</a></section>
          <section><h2>HỖ TRỢ KHÁCH HÀNG</h2><a routerLink="/chat">Chính sách giao hàng</a><a routerLink="/chat">Thanh toán &amp; đổi trả</a><a routerLink="/chat">Hướng dẫn đặt hàng</a></section>
        </div>
      </footer>
      }
    </div>
  `,
})
export class AppComponent {
  readonly cart = inject(CartService);
  readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  readonly showChatConsult = signal(false);
  searchText = '';

  get isAuthRoute() {
    const path = this.router.url.split('?')[0];
    return path === '/login' || path === '/register';
  }

  get isProductsActive() { return this.router.url.includes('#featured-products'); }
  get isStoreHomeRoute() { return this.router.url.split(/[?#]/)[0] === '/'; }
  get isHomeActive() { return this.router.url.split(/[?#]/)[0] === '/' && !this.isProductsActive; }

  onRouteActivate() {
    this.showChatConsult.set(false);
    requestAnimationFrame(() => this.updateChatVisibility());
  }

  @HostListener('window:scroll')
  updateChatVisibility() {
    if (this.isAuthRoute || !this.isStoreHomeRoute) {
      this.showChatConsult.set(false);
      return;
    }
    const scrollRange = document.documentElement.scrollHeight - window.innerHeight;
    this.showChatConsult.set(scrollRange > 0 && window.scrollY >= scrollRange * 0.5);
  }

  submitSearch() {
    void this.router.navigate(['/'], { queryParams: this.searchText.trim() ? { q: this.searchText.trim() } : {} });
  }

  logout() { this.auth.logout().subscribe(() => void this.router.navigate(['/login'])); }
}
