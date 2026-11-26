import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthState, apiErrorMessage } from './auth-state';

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="auth-page">
      <div class="auth-copy"><h1>Đổi mật khẩu tạm</h1><p>Đặt mật khẩu mới để tiếp tục sử dụng tài khoản.</p></div>
      @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
      @if (success()) { <p class="notice notice-success" role="status">Đã đổi mật khẩu. Đang mở trang làm việc…</p> }
      <form class="form-stack" (ngSubmit)="submit()" #form="ngForm" novalidate>
        <label for="currentPassword">Mật khẩu tạm hiện tại</label>
        <input id="currentPassword" name="currentPassword" [(ngModel)]="currentPassword" type="password" required autocomplete="current-password">
        <label for="newPassword">Mật khẩu mới</label>
        <input id="newPassword" name="newPassword" [(ngModel)]="newPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password">
        <label for="confirmPassword">Nhập lại mật khẩu mới</label>
        <input id="confirmPassword" name="confirmPassword" [(ngModel)]="confirmPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password">
        @if (newPassword && confirmPassword && newPassword !== confirmPassword) { <p class="field-error">Hai mật khẩu chưa khớp.</p> }
        <button type="submit" [disabled]="busy() || form.invalid || newPassword !== confirmPassword">{{ busy() ? 'Đang lưu…' : 'Lưu mật khẩu mới' }}</button>
      </form>
    </section>
  `,
})
export class ChangePasswordComponent {
  private readonly auth = inject(AuthState); private readonly router = inject(Router);
  readonly busy = signal(false); readonly success = signal(false); readonly error = signal('');
  currentPassword = ''; newPassword = ''; confirmPassword = '';

  submit() {
    this.error.set(''); this.busy.set(true);
    this.auth.changePassword(this.currentPassword, this.newPassword).subscribe({
      next: () => {
        this.busy.set(false); this.success.set(true);
        const destination = this.auth.hasRole('OWNER') ? '/chat' : this.auth.hasRole('ADMIN') ? '/accounts' : '/account';
        void this.router.navigateByUrl(destination);
      },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không đổi được mật khẩu. Hãy kiểm tra mật khẩu hiện tại.')); },
    });
  }
}
