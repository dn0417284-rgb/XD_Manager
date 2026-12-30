import { CurrencyPipe } from '@angular/common';
import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MaterialArtworkComponent } from '../../../shared/material-artwork.component';
import { Product } from '../../../shared/api';
import { CartService } from './core/cart.service';
import { AvatarService } from './core/avatar.service';
import { pushRecentSearch } from './core/search-history';
import { StorefrontApiService } from './core/storefront-api.service';
import { AuthState } from '../../../shared/auth-state';
import { ChatbotWidgetComponent } from '../../../shared/chatbot-widget.component';
import { NotificationBellComponent } from '../../../shared/notification-bell.component';

@Component({
  selector: 'app-root',
  imports: [CurrencyPipe, FormsModule, MaterialArtworkComponent, ChatbotWidgetComponent, NotificationBellComponent, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly cart = inject(CartService);
  readonly avatar = inject(AvatarService);
  readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(StorefrontApiService);
  readonly showChatConsult = signal(false);
  readonly profileMenuOpen = signal(false);
  readonly suggestions = signal<Product[]>([]);
  readonly showSuggestions = signal(false);
  private suggestTimer: ReturnType<typeof setTimeout> | undefined;
  searchText = '';

  constructor() {
    this.route.queryParamMap.subscribe((params) => {
      this.searchText = params.get('q') ?? '';
    });
  }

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
    this.hideSuggestions();
    const term = this.searchText.trim();
    if (term) pushRecentSearch(this.auth.user()?.id ?? null, term);
    void this.router.navigate(['/'], { queryParams: term ? { q: term } : {} });
  }

  // Gợi ý tức thì khi gõ từ khóa, chờ 250ms sau lần gõ cuối mới gọi API (debounce).
  onSearchChange(value: string) {
    this.searchText = value;
    if (this.suggestTimer) clearTimeout(this.suggestTimer);
    const term = value.trim();
    if (!term) { this.suggestions.set([]); this.showSuggestions.set(false); return; }
    this.suggestTimer = setTimeout(() => this.loadSuggestions(term), 250);
  }

  private loadSuggestions(term: string) {
    this.api.suggestProducts(term).subscribe({
      next: (products) => {
        if (this.searchText.trim() !== term) return;
        this.suggestions.set(products);
        this.showSuggestions.set(products.length > 0);
      },
      error: () => { this.suggestions.set([]); this.showSuggestions.set(false); },
    });
  }

  hideSuggestions() {
    if (this.suggestTimer) clearTimeout(this.suggestTimer);
    this.showSuggestions.set(false);
  }

  onSearchBlur() {
    // Trễ một nhịp để cú nhấp vào gợi ý kịp kích hoạt trước khi dropdown đóng.
    this.suggestTimer = setTimeout(() => this.showSuggestions.set(false), 150);
  }

  @HostListener('document:click', ['$event']) closeProfileMenu(event: MouseEvent) { if (!(event.target as HTMLElement).closest('.store-profile-menu')) this.profileMenuOpen.set(false); }
  logout() { this.profileMenuOpen.set(false); this.auth.logout().subscribe(() => void this.router.navigate(['/login'])); }
}
