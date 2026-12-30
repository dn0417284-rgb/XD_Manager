import { Component, DestroyRef, HostListener, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthState } from '../../../shared/auth-state';
import { ChatbotWidgetComponent } from '../../../shared/chatbot-widget.component';
import { NotificationBellComponent } from '../../../shared/notification-bell.component';
import { pages } from './app.routes';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { signal } from '@angular/core';

@Component({
  selector: 'app-root',
  imports: [ChatbotWidgetComponent, NotificationBellComponent, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly auth = inject(AuthState);
  readonly profileMenuOpen = signal(false);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  get operationsPages() {
    return pages.filter(page => ['catalog', 'inventory', 'movements', 'counts', 'orders', 'returns', 'damaged-returns', 'shipping', 'purchasing', 'receipts'].includes(page.path) && page.roles.some(role => this.auth.hasRole(role)));
  }
  get insightPages() {
    return pages.filter(page => page.path === 'reports' && page.roles.some(role => this.auth.hasRole(role)));
  }

  constructor() {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.admin-sidebar-scroll .admin-nav-link.active')?.scrollIntoView({ block: 'nearest' }));
    });
  }

  get currentArea() {
    const path = this.router.url.split(/[?#]/)[0].replace(/^\//, '');
    if (path === 'settings') return 'Cài đặt';
    if (path === 'profile') return 'Thông tin cá nhân';
    if (path === 'dashboard') return 'Tổng quan';
    if (path === 'accounts') return this.auth.hasRole('ADMIN') ? 'Tài khoản OWNER' : 'Nhân viên kho';
    if (path === 'chat') return 'Hộp thư khách hàng';
    return pages.find(page => page.path === path)?.title ?? 'Vận hành cửa hàng';
  }

  get roleLabel() {
    if (this.auth.hasRole('ADMIN')) return 'ADMIN';
    if (this.auth.hasRole('OWNER')) return 'OWNER';
    if (this.auth.hasRole('WAREHOUSE')) return 'WAREHOUSE';
    return this.auth.user()?.roles?.join(' · ') ?? '';
  }

  get userInitial() { return this.auth.user()?.displayName?.slice(0, 1).toUpperCase() ?? 'U'; }
  @HostListener('document:click', ['$event']) closeProfileMenu(event: MouseEvent) { if (!(event.target as HTMLElement).closest('.admin-profile-menu')) this.profileMenuOpen.set(false); }
  logout() { this.profileMenuOpen.set(false); this.auth.logout().subscribe(() => void this.router.navigate(['/login'])); }
}
