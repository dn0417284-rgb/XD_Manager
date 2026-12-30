import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthState } from '../../../../../shared/auth-state';

@Component({
  selector: 'app-admin-profile',
  imports: [RouterLink],
  template: `
    @if (auth.user(); as user) {
      <section class="surface">
        <h1>Thông tin cá nhân</h1>
        <dl>
          <dt>Tên hiển thị</dt><dd>{{ user.displayName }}</dd>
          <dt>Email</dt><dd>{{ user.email }}</dd>
          <dt>Vai trò</dt><dd>{{ user.roles.join(' · ') }}</dd>
        </dl>
        <a routerLink="/change-password">Đổi mật khẩu</a>
      </section>
    }
  `,
  styles: `
    section { max-width: 42rem; padding: clamp(1rem, 4vw, 2rem); }
    h1 { margin: 0; font-size: 1.5rem; }
    dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1rem; margin: 1.5rem 0; }
    dt { color: var(--muted); }
    dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    a { color: var(--action); font-weight: 600; }
  `,
})
export class ProfileComponent {
  readonly auth = inject(AuthState);
}
