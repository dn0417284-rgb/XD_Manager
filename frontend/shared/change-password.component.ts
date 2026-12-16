import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthState, apiErrorMessage } from './auth-state';

@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.css',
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
