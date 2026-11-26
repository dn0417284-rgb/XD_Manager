import { Component, DestroyRef, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthState } from '../../../shared/auth-state';
import { pages } from './app.routes';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <a class="skip-link" href="#admin-content">Đến nội dung chính</a>
    <div class="admin-layout min-h-screen bg-canvas text-ink" [class.admin-login-layout]="!auth.user()">
      @if (auth.user()) {
        <aside class="admin-sidebar bg-brand-950 text-white">
          <a class="admin-brand" routerLink="/dashboard" aria-label="XD Manager, trang quản trị"><span class="admin-brand-mark"><span>XD.</span></span><span class="admin-brand-copy"><strong>XD MANAGER</strong><small>STORE OPERATIONS</small></span></a>
          <div class="admin-sidebar-scroll">
            <nav class="admin-nav" aria-label="Điều hướng quản trị">
              <p class="admin-caption">Không gian làm việc</p>
              <a class="admin-nav-link" routerLink="/dashboard" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"><span class="admin-nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg></span><span>Tổng quan</span></a>

              <p class="admin-caption">Vận hành cửa hàng</p>
              @for (page of operationsPages; track page.path) {
                <a class="admin-nav-link" [routerLink]="['/', page.path]" routerLinkActive="active"><span class="admin-nav-icon">
                  @switch (page.icon) {
                    @case ('catalog') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 7 8-4 8 4-8 4-8-4ZM4 7v10l8 4 8-4V7M12 11v10"/></svg> }
                    @case ('inventory') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/></svg> }
                    @case ('orders') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h10l4 4v14H3V3h4ZM7 3v5h10V3M7 13h10M7 17h6"/></svg> }
                    @case ('shipping') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h11v12H3zM14 10h4l3 3v5h-7z"/><circle cx="7.5" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></svg> }
                    @case ('supply') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4"/></svg> }
                  }
                </span><span>{{ page.title }}</span></a>
              }

              <p class="admin-caption">Phân tích &amp; cấu hình</p>
              @for (page of insightPages; track page.path) {
                <a class="admin-nav-link" [routerLink]="['/', page.path]" routerLinkActive="active"><span class="admin-nav-icon">
                  @if (page.icon === 'reports') { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18M7 14l4-4 4 3 6-7"/></svg> }
                  @else { <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M22 11h-6"/></svg> }
                </span><span>{{ page.title }}</span></a>
              }
              @if (auth.hasRole('ADMIN', 'OWNER')) {
                <a class="admin-nav-link" routerLink="/accounts" routerLinkActive="active"><span class="admin-nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M22 11h-6"/></svg></span><span>Tài khoản</span></a>
              }
              @if (auth.hasRole('OWNER')) {
                <p class="admin-caption">Chăm sóc khách hàng</p>
                <a class="admin-nav-link" routerLink="/chat" routerLinkActive="active"><span class="admin-nav-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5ZM7 10h10M7 14h6"/></svg></span><span>Hộp thư</span></a>
              }
            </nav>
          </div>
          <div class="admin-sidebar-footer"><span class="admin-sidebar-footer-mark">XD.</span><span><strong>XD Manager</strong><small>Vận hành cửa hàng</small></span></div>
        </aside>
      }
      <div class="admin-main-column">
        @if (auth.user()) {
          <header class="admin-topbar">
            <div class="admin-topbar-context"><span class="admin-topbar-overline">XD MANAGER <i>/</i> KHÔNG GIAN QUẢN TRỊ</span><strong>{{ currentArea }}</strong></div>
            <div class="admin-topbar-actions">
              <div class="admin-topbar-user"><span class="admin-user-avatar" aria-hidden="true">{{ userInitial }}</span><span><strong>{{ auth.user()?.displayName }}</strong><small>{{ roleLabel }}</small></span></div>
              <span class="admin-topbar-divider" aria-hidden="true"></span>
              <button class="admin-topbar-logout" type="button" (click)="logout()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3M21 3v18"/></svg><span>Đăng xuất</span></button>
            </div>
          </header>
        }
        <main id="admin-content" class="admin-content mx-auto w-full"><router-outlet /></main>
      </div>
    </div>
  `,
})
export class AppComponent {
  readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly operationsPages = pages.filter(page => ['catalog', 'inventory', 'orders', 'shipping', 'purchasing'].includes(page.path));
  readonly insightPages = pages.filter(page => ['reports', 'roles'].includes(page.path));

  constructor() {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.admin-sidebar-scroll .admin-nav-link.active')?.scrollIntoView({ block: 'nearest' }));
    });
  }

  get currentArea() {
    const path = this.router.url.split(/[?#]/)[0].replace(/^\//, '');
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
  logout() { this.auth.logout().subscribe(() => void this.router.navigate(['/login'])); }
}
