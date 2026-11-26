import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthState, apiErrorMessage } from './auth-state';

type AuthMode = 'login' | 'register';
type AuthPortal = 'storefront' | 'admin';

@Component({
  selector: 'app-auth-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="auth-form-content">
      <div class="auth-form-heading">
        <p class="auth-form-kicker">{{ portal() === 'admin' ? 'XD MANAGER · QUẢN TRỊ' : mode() === 'register' ? 'TÀI KHOẢN KHÁCH HÀNG' : 'CHÀO MỪNG TRỞ LẠI' }}</p>
        <h1>{{ portal() === 'admin' ? 'Đăng nhập quản trị' : mode() === 'register' ? 'Tạo tài khoản' : 'Đăng nhập' }}</h1>
        <p>{{ portal() === 'admin' ? 'Dành cho nhân sự được cấp tài khoản bởi XD Manager.' : mode() === 'register' ? 'Lưu hồ sơ, địa chỉ nhận hàng và trao đổi với cửa hàng thuận tiện hơn.' : 'Tiếp tục quản lý hồ sơ, địa chỉ và cuộc trao đổi với cửa hàng.' }}</p>
      </div>

      @if (error()) { <p class="auth-error" role="alert" tabindex="-1">{{ error() }}</p> }

      <form class="auth-fields" (ngSubmit)="submit()" #form="ngForm" novalidate>
        @if (mode() === 'register') {
          <div class="auth-field">
            <label for="authDisplayName">Tên hiển thị</label>
            <input id="authDisplayName" name="displayName" [(ngModel)]="displayName" required maxlength="120" autocomplete="name" placeholder="Nguyễn Minh Anh">
          </div>
        }
        <div class="auth-field">
          <label for="authEmail">Email</label>
          <input id="authEmail" name="email" [(ngModel)]="email" required email maxlength="254" type="email" autocomplete="email" placeholder="ban@example.com">
        </div>
        <div class="auth-field">
          <label for="authPassword">Mật khẩu</label>
          <div class="auth-password-wrap">
            <input id="authPassword" name="password" [(ngModel)]="password" required minlength="8" maxlength="128" [type]="showPassword() ? 'text' : 'password'" [attr.autocomplete]="mode() === 'register' ? 'new-password' : 'current-password'" placeholder="{{ mode() === 'register' ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu của bạn' }}">
            <button class="auth-password-toggle" type="button" (click)="showPassword.update(value => !value)" [attr.aria-label]="showPassword() ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'">{{ showPassword() ? 'Ẩn' : 'Hiện' }}</button>
          </div>
          @if (mode() === 'register') { <small class="auth-field-hint">Mật khẩu cần ít nhất 8 ký tự.</small> }
        </div>

        <button class="auth-submit" type="submit" [disabled]="busy() || form.invalid">
          @if (busy()) { <span class="auth-spinner" aria-hidden="true"></span>Đang xử lý… }
          @else { {{ mode() === 'register' ? 'Tạo tài khoản khách hàng' : portal() === 'admin' ? 'Đăng nhập quản trị' : 'Đăng nhập' }} <span aria-hidden="true">→</span> }
        </button>
      </form>

      @if (portal() === 'storefront') {
        <p class="auth-form-switch">
          @if (mode() === 'register') { Đã có tài khoản? <a routerLink="/login">Đăng nhập</a> }
          @else { Chưa có tài khoản? <a routerLink="/register">Tạo tài khoản khách hàng</a> }
        </p>
      }
      @if (portal() === 'admin') { <p class="auth-admin-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/></svg> Tài khoản được quản lý bởi quản trị viên hệ thống.</p> }
    </div>
  `,
})
export class AuthFormComponent {
  readonly mode = input<AuthMode>('login');
  readonly portal = input<AuthPortal>('storefront');
  readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly showPassword = signal(false);
  email = '';
  password = '';
  displayName = '';

  submit() {
    this.error.set('');
    this.busy.set(true);
    const request = this.mode() === 'register'
      ? this.auth.register(this.email, this.password, this.displayName)
      : this.auth.login(this.email, this.password);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        const user = this.auth.user();
        if (this.portal() === 'admin' && (!user || user.roles.includes('CUSTOMER') || !user.roles.some((role) => ['ADMIN', 'OWNER', 'WAREHOUSE'].includes(role)))) {
          this.error.set('Tài khoản khách hàng chỉ có thể đăng nhập tại khu vực dành cho khách hàng.');
          this.auth.logout().subscribe();
          return;
        }
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const safeReturn = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : null;
        void this.router.navigateByUrl(user?.mustChangePassword ? '/change-password' : safeReturn ?? this.defaultDestination());
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Không thể xác thực. Hãy kiểm tra thông tin rồi thử lại.'));
      },
    });
  }

  private defaultDestination() {
    if (this.portal() === 'admin' && (this.auth.hasRole('ADMIN') || this.auth.hasRole('OWNER') || this.auth.hasRole('WAREHOUSE'))) return '/dashboard';
    if (this.auth.hasRole('OWNER')) return '/chat';
    if (this.auth.hasRole('ADMIN')) return '/accounts';
    return this.portal() === 'admin' ? '/catalog' : '/account';
  }
}
