import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CartService } from './core/cart.service';
import { AuthState } from '../../../shared/auth-state';

@Component({
  selector: 'app-root',
  imports: [FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly cart = inject(CartService);
  readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly showChatConsult = signal(false);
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
    void this.router.navigate(['/'], { queryParams: this.searchText.trim() ? { q: this.searchText.trim() } : {} });
  }

  logout() { this.auth.logout().subscribe(() => void this.router.navigate(['/login'])); }
}
