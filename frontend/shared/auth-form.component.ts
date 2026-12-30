import { Component, DestroyRef, ElementRef, viewChild, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthState, apiErrorMessage } from './auth-state';

import { firstValueFrom } from 'rxjs';
import { CustomerApi } from './customer-api';
import { forgetLogin, recalledLogin, rememberLogin } from './remember-login';

type AuthMode = 'login' | 'register';
type AuthPortal = 'storefront' | 'admin';

let googleScript: Promise<void> | undefined;

declare global {
  interface Window {
    __XD_GOOGLE_CLIENT_ID__?: string;
    google?: {
      accounts: {
        id: {
          initialize(config: { client_id: string; ux_mode: 'popup'; callback: (response: { credential?: string }) => void }): void;
          renderButton(host: HTMLElement, options: Record<string, unknown>): void;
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
  private readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly showPassword = signal(false);
  readonly showConfirm = signal(false);
  readonly sent = signal(false);
  readonly proof = signal('');
  readonly remaining = signal(0);
  readonly remember = signal(false);
  readonly googleError = signal(false);
  private readonly googleButton = viewChild<ElementRef<HTMLElement>>('googleButton');
  private readonly customer = inject(CustomerApi);
  private readonly destroy = inject(DestroyRef);
  private timer?: number;
  email = '';
  password = '';
  confirmation = '';
  displayName = '';
  phone = '';
  otp = '';

  ngOnInit() {
    this.destroy.onDestroy(() => window.clearInterval(this.timer));
    if (this.portal() !== 'storefront' || this.mode() !== 'login') return;
    void recalledLogin().then(saved => {
      if (!saved || this.email || this.password || this.busy() || this.destroy.destroyed) return;
      this.email = saved.email;
      this.password = saved.password;
      this.remember.set(true);
    }).catch(() => this.error.set('Không đọc được thông tin đã nhớ. Hãy nhập lại mật khẩu.'));
  }

  toggleRemember() {
    this.remember.update(value => !value);
    if (!this.remember()) {
      try { forgetLogin(); }
      catch { this.error.set('Không thể xóa dữ liệu. Hãy xóa dữ liệu trang trong trình duyệt.'); }
    }
  }

  resetEmail() {
    this.proof.set('');
    this.sent.set(false);
    this.error.set('');
    this.otp = this.password = this.confirmation = '';
    this.showPassword.set(false);
    this.showConfirm.set(false);
  }

  async sendOtp() {
    if (this.busy() || this.remaining()) return;
    this.busy.set(true);
    this.error.set('');
    this.otp = '';
    try {
      const { data } = await firstValueFrom(this.auth.sendOtp(this.email.trim(), 'REGISTER'));
      if (this.destroy.destroyed) return;
      if (data.delivery !== 'EMAIL') {
        this.error.set('Chưa gửi được email xác thực.');
        return;
      }
      this.email = data.email;
      this.sent.set(true);
      this.startCountdown();
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'Không gửi được mã OTP. Hãy thử lại.'));
    } finally { this.busy.set(false); }
  }

  private startCountdown() {
    window.clearInterval(this.timer);
    const end = Date.now() + 60000;
    this.remaining.set(60);
    this.timer = window.setInterval(() => {
      this.remaining.set(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
      if (!this.remaining()) window.clearInterval(this.timer);
    }, 1000);
  }

  updateRegistrationOtp(code: string) {
    if (code === this.otp) return;
    this.otp = code;
    if (code.length === 6) void this.verifyOtp();
  }

  async verifyOtp() {
    if (this.busy() || !this.sent() || !/^\d{6}$/.test(this.otp)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const { data } = await firstValueFrom(this.auth.verifyOtp(this.email, 'REGISTER', this.otp));
      if (data.verified && data.proof) this.proof.set(data.proof);
      else this.error.set('Chưa xác nhận được mã OTP.');
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'Không xác nhận được mã OTP.'));
    } finally { this.busy.set(false); }
  }

  async submit() {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    const email = this.email.trim();
    const password = this.password;
    try {
      if (this.mode() === 'register') {
        if (!this.proof() || password !== this.confirmation || !this.displayName.trim()) return;
        const name = this.displayName.trim();
        await firstValueFrom(this.auth.register(email, password, name, this.otp, this.proof()));
        if (this.phone.trim()) {
          try { await firstValueFrom(this.customer.updateProfile({ name, phone: this.phone.trim() })); }
          catch { window.alert('Tài khoản đã được tạo. Hãy bổ sung lại số điện thoại trong hồ sơ.'); }
        }
        void this.router.navigateByUrl('/');
        return;
      }
      await firstValueFrom(this.auth.login(email, password));
      if (this.portal() === 'storefront' && this.remember()) {
        try { await rememberLogin(email, password); }
        catch { window.alert('Đăng nhập thành công nhưng trình duyệt không lưu được mật khẩu.'); }
      }
      this.afterAuthenticated();
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'Không thể xác thực. Hãy kiểm tra thông tin rồi thử lại.'));
    } finally { this.busy.set(false); }
  }

  ngAfterViewInit() {
    if (this.googleButton()) void this.loadGoogle();
  }

  async loadGoogle() {
    this.googleError.set(false);
    try {
      const clientId = window.__XD_GOOGLE_CLIENT_ID__?.trim();
      if (!clientId) throw new Error('Missing client ID');
      if (!window.google?.accounts?.id) {
        googleScript ??= new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://accounts.google.com/gsi/client?hl=vi';
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject();
          document.head.appendChild(script);
        });
        await googleScript;
      }
      const host = this.googleButton()?.nativeElement;
      if (!host || this.destroy.destroyed) return;
      const gis = window.google!.accounts.id;
      gis.initialize({
        client_id: clientId, ux_mode: 'popup',
        callback: response => this.completeGoogle(response.credential),
      });
      gis.renderButton(host, {
        type: 'standard', size: 'large', text: 'signin_with', locale: 'vi',
        width: Math.min(400, host.clientWidth),
      });
    } catch {
      googleScript = undefined;
      this.googleError.set(true);
    }
  }

  readonly googleEmail = signal('');
  readonly googleOtp = signal('');
  readonly otpPosition = signal(0);
  private readonly otpInput = viewChild<ElementRef<HTMLInputElement>>('otpInput');
  private googleToken = '';
  private committedGoogleOtp = '';

  updateOtp(input: HTMLInputElement, event: Event) {
    const code = input.value.replace(/\D/g, '').slice(0, 6);
    // Leave the native composition buffer intact until the IME commits.
    if (!(event as InputEvent).isComposing && input.value !== code) input.value = code;
    this.googleOtp.set(code);
    this.syncOtpPosition(input);
    // An IME can emit both compositionend and input for the same code.
    if ((event as InputEvent).isComposing || code === this.committedGoogleOtp) return;
    this.committedGoogleOtp = code;
    if (code.length === 6) this.confirmGoogle();
  }

  syncOtpPosition(input: HTMLInputElement) {
    this.otpPosition.set(Math.min(input.selectionStart ?? input.value.length, 5));
  }

  pasteOtp(input: HTMLInputElement, event: ClipboardEvent) {
    const code = event.clipboardData?.getData('text/plain').replace(/\D/g, '').slice(0, 6);
    if (!code || this.busy()) return;
    event.preventDefault();
    if (code.length === 6) input.value = code;
    else input.setRangeText(code, input.selectionStart ?? 0, input.selectionEnd ?? 0, 'end');
    this.updateOtp(input, event);
  }

  confirmGoogle() {
    const otp = this.googleOtp();
    if (otp.length === 6) void this.completeGoogle(this.googleToken, otp);
  }

  resendGoogle() {
    if (!this.remaining()) void this.completeGoogle(this.googleToken);
  }

  cancelGoogle() {
    this.googleToken = '';
    this.googleEmail.set('');
    this.googleOtp.set('');
    this.error.set('');
  }

  private async completeGoogle(idToken?: string, otp?: string) {
    if (this.destroy.destroyed || this.busy()) return;
    if (!idToken) { this.error.set('Google không trả về mã đăng nhập.'); return; }
    this.busy.set(true);
    this.error.set('');
    try {
      const { data } = await firstValueFrom(this.auth.loginWithGoogle({ idToken, otp }));
      if (this.destroy.destroyed) return;
      if ('requiresOtp' in data) {
        this.googleToken = idToken;
        this.googleEmail.set(data.email);
        this.googleOtp.set('');
        this.committedGoogleOtp = '';
        this.startCountdown();
        this.otpPosition.set(0);
        requestAnimationFrame(() => this.otpInput()?.nativeElement.focus());
        return;
      }
      this.googleToken = '';
      void this.router.navigateByUrl('/');
    } catch (error) {
      this.error.set(apiErrorMessage(error, 'Không đăng nhập được bằng Google.'));
    } finally { this.busy.set(false); }
  }

  private afterAuthenticated() {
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
