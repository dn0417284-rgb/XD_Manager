import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthState, OtpDelivery, apiErrorMessage } from './auth-state';

type AuthMode = 'login' | 'register';
type AuthPortal = 'storefront' | 'admin';

// Cấu hình Google Sign-In: nếu quản trị viên gán biến toàn cục này thì dùng luồng Google thật,
// ngược lại dùng chế độ thử nghiệm bằng email (khi máy chủ chưa cấu hình GOOGLE_CLIENT_ID).
declare global {
  interface Window {
    __XD_GOOGLE_CLIENT_ID__?: string;
    google?: {
      accounts: {
        id: {
          initialize(config: { client_id: string; callback: (response: { credential?: string }) => void }): void;
          prompt(): void;
        };
      };
    };
  }
}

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
  readonly otpEnabled = signal(false);
  readonly otpCode = signal('');
  readonly otpSending = signal(false);
  readonly otpDelivery = signal<OtpDelivery | null>(null);
  readonly otpNote = signal('');
  readonly googleOpen = signal(false);
  readonly googleBusy = signal(false);
  readonly googleClientId = window.__XD_GOOGLE_CLIENT_ID__ ?? '';
  email = '';
  password = '';
  displayName = '';
  googleEmail = '';
  googleName = '';

  // Bật/tắt lớp xác thực OTP; khi tắt thì xoá trạng thái mã đã gửi.
  toggleOtp() {
    const next = !this.otpEnabled();
    this.otpEnabled.set(next);
    this.otpCode.set('');
    this.otpDelivery.set(null);
    this.otpNote.set('');
  }

  private otpPurpose(): 'LOGIN' | 'REGISTER' {
    return this.mode() === 'register' ? 'REGISTER' : 'LOGIN';
  }

  // Gửi mã OTP 6 số tới email đang nhập; máy chủ trả kèm devOtp khi chưa cấu hình SMTP.
  sendOtp() {
    const email = this.email.trim();
    if (!email) {
      this.error.set('Nhập email trước khi yêu cầu mã OTP.');
      return;
    }
    this.error.set('');
    this.otpSending.set(true);
    this.otpNote.set('');
    this.auth.sendOtp(email, this.otpPurpose()).subscribe({
      next: (response) => {
        this.otpSending.set(false);
        this.otpDelivery.set(response.data);
        this.otpNote.set(response.data.delivery === 'DEMO'
          ? 'Chế độ thử nghiệm: máy chủ chưa cấu hình SMTP nên mã hiển thị ngay bên dưới.'
          : `Đã gửi mã OTP tới ${response.data.email}.`);
      },
      error: (error: unknown) => {
        this.otpSending.set(false);
        this.error.set(apiErrorMessage(error, 'Không gửi được mã OTP. Hãy thử lại.'));
      },
    });
  }

  submit() {
    this.error.set('');
    this.busy.set(true);
    const otp = this.otpEnabled() && this.otpCode().trim() ? this.otpCode().trim() : undefined;
    const request = this.mode() === 'register'
      ? this.auth.register(this.email, this.password, this.displayName, otp)
      : this.auth.login(this.email, this.password, otp);
    request.subscribe({
      next: () => this.afterAuthenticated(),
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Không thể xác thực. Hãy kiểm tra thông tin rồi thử lại.'));
      },
    });
  }

  toggleGoogle() {
    const next = !this.googleOpen();
    this.googleOpen.set(next);
    this.error.set('');
    if (next) {
      if (this.googleClientId) void this.startGoogleIdentity();
      else if (!this.googleEmail) this.googleEmail = this.email.trim();
    }
  }

  // Chế độ thử nghiệm (chưa cấu hình GOOGLE_CLIENT_ID): đăng nhập bằng email Google.
  continueWithGoogleDemo() {
    const email = this.googleEmail.trim();
    if (!email) {
      this.error.set('Nhập email Google để tiếp tục.');
      return;
    }
    this.error.set('');
    this.googleBusy.set(true);
    this.auth.loginWithGoogle({ email, displayName: this.googleName.trim() || undefined }).subscribe({
      next: () => this.afterAuthenticated(),
      error: (error: unknown) => {
        this.googleBusy.set(false);
        this.error.set(apiErrorMessage(error, 'Không đăng nhập được bằng Google.'));
      },
    });
  }

  // Luồng Google thật: nạp thư viện Google Identity Services rồi mở hộp thoại chọn tài khoản.
  private async startGoogleIdentity() {
    const ready = await this.loadGoogleScript();
    if (!ready || !window.google) {
      if (!this.googleEmail) this.googleEmail = this.email.trim();
      return;
    }
    window.google.accounts.id.initialize({
      client_id: this.googleClientId,
      callback: (response) => this.completeGoogle(response.credential),
    });
    window.google.accounts.id.prompt();
  }

  private completeGoogle(credential?: string) {
    if (!credential) return;
    this.googleBusy.set(true);
    this.auth.loginWithGoogle({ idToken: credential }).subscribe({
      next: () => this.afterAuthenticated(),
      error: (error: unknown) => {
        this.googleBusy.set(false);
        this.error.set(apiErrorMessage(error, 'Không đăng nhập được bằng Google.'));
      },
    });
  }

  private loadGoogleScript(): Promise<boolean> {
    if (window.google) return Promise.resolve(true);
    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => resolve(!!window.google);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }

  // Sau khi xác thực thành công: kiểm tra quyền vào cổng quản trị rồi điều hướng tới đích phù hợp.
  private afterAuthenticated() {
    this.busy.set(false);
    this.googleBusy.set(false);
    const user = this.auth.user();
    if (this.portal() === 'admin' && (!user || user.roles.includes('CUSTOMER') || !user.roles.some((role) => ['ADMIN', 'OWNER', 'WAREHOUSE'].includes(role)))) {
      this.error.set('Tài khoản khách hàng chỉ có thể đăng nhập tại khu vực dành cho khách hàng.');
      this.auth.logout().subscribe();
      return;
    }
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const safeReturn = returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : null;
    void this.router.navigateByUrl(user?.mustChangePassword ? '/change-password' : safeReturn ?? this.defaultDestination());
  }

  private defaultDestination() {
    if (this.portal() === 'admin' && (this.auth.hasRole('ADMIN') || this.auth.hasRole('OWNER') || this.auth.hasRole('WAREHOUSE'))) return '/dashboard';
    if (this.auth.hasRole('OWNER')) return '/chat';
    if (this.auth.hasRole('ADMIN')) return '/accounts';
    return this.portal() === 'admin' ? '/catalog' : '/account';
  }
}
