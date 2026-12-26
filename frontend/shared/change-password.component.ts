import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthState, OtpDelivery, apiErrorMessage } from './auth-state';

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.css',
})
export class ChangePasswordComponent {
  private readonly auth = inject(AuthState); private readonly router = inject(Router);
  readonly busy = signal(false); readonly success = signal(false); readonly error = signal('');
  readonly otpEnabled = signal(false); readonly otpCode = signal(''); readonly otpSending = signal(false);
  readonly otpDelivery = signal<OtpDelivery | null>(null); readonly otpNote = signal('');
  currentPassword = ''; newPassword = ''; confirmPassword = '';

  // Bật/tắt lớp xác thực OTP khi đổi mật khẩu.
  toggleOtp() {
    const next = !this.otpEnabled();
    this.otpEnabled.set(next);
    this.otpCode.set('');
    this.otpDelivery.set(null);
    this.otpNote.set('');
  }

  // Gửi mã OTP tới email tài khoản đang đăng nhập.
  sendOtp() {
    const email = this.auth.user()?.email;
    if (!email) return;
    this.error.set(''); this.otpSending.set(true); this.otpNote.set('');
    this.auth.sendOtp(email, 'CHANGE_PASSWORD').subscribe({
      next: (response) => {
        this.otpSending.set(false);
        this.otpDelivery.set(response.data);
        this.otpNote.set(response.data.delivery === 'DEMO'
          ? 'Chế độ thử nghiệm: máy chủ chưa cấu hình SMTP nên mã hiển thị ngay bên dưới.'
          : `Đã gửi mã OTP tới ${response.data.email}.`);
      },
      error: (error: unknown) => { this.otpSending.set(false); this.error.set(apiErrorMessage(error, 'Không gửi được mã OTP. Hãy thử lại.')); },
    });
  }

  submit() {
    this.error.set(''); this.busy.set(true);
    const otp = this.otpEnabled() && this.otpCode().trim() ? this.otpCode().trim() : undefined;
    this.auth.changePassword(this.currentPassword, this.newPassword, otp).subscribe({
      next: () => {
        this.busy.set(false); this.success.set(true);
        const destination = this.auth.hasRole('OWNER') ? '/chat'
          : this.auth.hasRole('ADMIN') ? '/accounts'
          : this.auth.hasRole('WAREHOUSE') ? '/dashboard'
          : '/account';
        void this.router.navigateByUrl(destination);
      },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không đổi được mật khẩu. Hãy kiểm tra mật khẩu hiện tại.')); },
    });
  }
}
