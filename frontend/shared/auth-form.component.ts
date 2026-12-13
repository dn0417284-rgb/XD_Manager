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
  templateUrl: './auth-form.component.html',
  styleUrl: './auth-form.component.css',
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
