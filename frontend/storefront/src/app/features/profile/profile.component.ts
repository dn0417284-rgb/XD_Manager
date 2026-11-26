import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CustomerApi, type CustomerProfile } from '../../../../../shared/customer-api';
import { apiErrorMessage } from '../../../../../shared/auth-state';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, RouterLinkActive],
  template: `
    <div class="account-page">
      <nav class="account-tabs" aria-label="Tài khoản của tôi">
        <a routerLink="/account" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Hồ sơ</a>
        <a routerLink="/addresses" routerLinkActive="active">Địa chỉ nhận hàng</a>
        <a routerLink="/chat" routerLinkActive="active">Trao đổi với cửa hàng</a>
      </nav>
      <div class="account-content">
        <section class="page-heading"><h1>Hồ sơ của tôi</h1><p>Thông tin dùng cho tài khoản và liên hệ với cửa hàng.</p></section>
        @if (loading()) { <div class="skeleton-form" aria-label="Đang tải hồ sơ"><i></i><i></i><i></i></div> }
        @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
        @if (saved()) { <p class="notice notice-success" role="status">Hồ sơ đã được cập nhật.</p> }
        @if (!loading() && profile()) {
          <form class="surface form-stack profile-form" (ngSubmit)="save()" #form="ngForm" novalidate>
        <label for="profileName">Tên hiển thị <span aria-hidden="true">*</span></label>
        <input id="profileName" name="name" [(ngModel)]="name" required maxlength="120" autocomplete="name">
        <label for="profilePhone">Số điện thoại</label>
        <input id="profilePhone" name="phone" [(ngModel)]="phone" maxlength="32" type="tel" autocomplete="tel" aria-describedby="phoneHelp">
        <p id="phoneHelp" class="field-hint">Được lưu như bạn nhập, không tự chuẩn hóa.</p>
        <div class="form-actions"><button type="submit" [disabled]="saving() || form.invalid">{{ saving() ? 'Đang lưu…' : 'Lưu thay đổi' }}</button></div>
          </form>
        }
      </div>
    </div>
  `,
})
export class ProfileComponent {
  private readonly api = inject(CustomerApi);
  readonly loading = signal(true); readonly saving = signal(false); readonly saved = signal(false); readonly error = signal('');
  readonly profile = signal<CustomerProfile | null>(null);
  name = ''; phone = '';

  constructor() { this.load(); }

  save() {
    this.error.set(''); this.saved.set(false); this.saving.set(true);
    this.api.updateProfile({ name: this.name, phone: this.phone.length ? this.phone : null }).subscribe({
      next: ({ data }) => { this.profile.set(data); this.name = data.name; this.phone = data.phone ?? ''; this.saving.set(false); this.saved.set(true); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không lưu được hồ sơ. Hãy thử lại.')); },
    });
  }

  private load() {
    this.loading.set(true); this.error.set('');
    this.api.getProfile().subscribe({
      next: ({ data }) => { this.profile.set(data); this.name = data.name; this.phone = data.phone ?? ''; this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được hồ sơ. Hãy tải lại trang.')); },
    });
  }
}
