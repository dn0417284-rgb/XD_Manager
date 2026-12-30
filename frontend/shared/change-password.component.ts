import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthState, apiErrorMessage } from './auth-state';
import { forgetLogin, recalledLogin } from './remember-login';

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.css',
})
export class ChangePasswordComponent {
  private readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  readonly setup = computed(() => this.auth.user()?.hasPassword === false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly fields = [
    { key: 'current', label: 'Mật khẩu hiện tại' },
    { key: 'next', label: 'Mật khẩu mới' },
    { key: 'repeat', label: 'Nhập lại mật khẩu mới' },
  ] as const;
  readonly visible = { current: false, next: false, repeat: false };
  readonly passwords = { current: '', next: '', repeat: '' };
  readonly checks = [
    { label: 'Từ 8 đến 128 ký tự (bắt buộc)', pattern: /^.{8,128}$/ },
    { label: 'Có chữ hoa và chữ thường', pattern: /(?=.*\p{Lu})(?=.*\p{Ll})/u },
    { label: 'Có chữ số', pattern: /[0-9]/ },
    { label: 'Có ký tự đặc biệt', pattern: /[^\p{L}\p{N}\s]/u },
  ];

  submit() {
    const { current, next, repeat } = this.passwords;
    if (this.busy() || next !== repeat || !this.checks[0].pattern.test(next)) return;
    this.error.set('');
    this.busy.set(true);
    const email = this.auth.user()?.email.toLowerCase();
    this.auth.changePassword(this.setup() ? undefined : current, next).subscribe({
      next: () => {
        void recalledLogin().then(saved => {
          if (saved && saved.email.toLowerCase() === email) forgetLogin();
        }).catch(() => undefined);
        const destination = this.auth.hasRole('OWNER') ? '/chat'
          : this.auth.hasRole('ADMIN') ? '/accounts'
          : this.auth.hasRole('WAREHOUSE') ? '/dashboard'
          : '/account';
        void this.router.navigateByUrl(destination);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(error, 'Không lưu được mật khẩu. Vui lòng thử lại.'));
      },
    });
  }
}
