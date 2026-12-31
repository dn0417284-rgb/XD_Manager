import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { AuthState, apiErrorMessage } from '../../../../../shared/auth-state';
import { forkJoin, of } from 'rxjs';

interface ManagedAccount { id: string; email: string; displayName: string; phone?: string | null; isActive: boolean; mustChangePassword: boolean; createdAt: string }
interface Envelope<T> { data: T; meta?: { page: number; pageSize: number; total: number } }

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './accounts.component.html',
  styleUrl: './accounts.component.css',
})
export class AccountsComponent {
  private readonly http = inject(HttpClient); readonly auth = inject(AuthState);
  readonly isAdmin = this.auth.hasRole('ADMIN');
  readonly accounts = signal<ManagedAccount[]>([]); readonly loading = signal(true); readonly busy = signal(false);
  readonly error = signal(''); readonly success = signal(''); readonly total = signal(0); readonly tab = signal<'OWNER' | 'CUSTOMER'>('OWNER'); readonly createOpen = signal(false); readonly showPassword = signal(false); readonly showConfirmPassword = signal(false);
  readonly editingId = signal(''); readonly resetId = signal('');
  newEmail = ''; newName = ''; temporaryPassword = ''; confirmPassword = ''; editingName = ''; resetPasswordValue = '';
  private get endpoint() { return this.isAdmin ? (this.tab() === 'CUSTOMER' ? '/api/v1/admin/customers' : '/api/v1/admin/owners') : '/api/v1/staff'; }
  get listHeading() { return this.isAdmin ? (this.tab() === 'OWNER' ? '\u0043\u0068\u1ee7\u0020\u0063\u1eeda\u0020\u0068\u00e0\u006e\u0067\u0020\u0074\u0072\u006f\u006e\u0067\u0020\u0068\u1ec7\u0020\u0074\u0068\u1ed1\u006e\u0067' : '\u004b\u0068\u00e1\u0063\u0068\u0020\u0068\u00e0\u006e\u0067\u0020\u0074\u0072\u006f\u006e\u0067\u0020\u0068\u1ec7\u0020\u0074\u0068\u1ed1\u006e\u0067') : '\u004e\u0068\u00e2\u006e\u0020\u0076\u0069\u00ea\u006e\u0020\u006b\u0068\u006f'; }
  get activeCount() { return this.accounts().filter(account => account.isActive).length; }
  get passwordSetupCount() { return this.accounts().filter(account => account.mustChangePassword).length; }

  constructor() { this.load(); }

  selectTab(tab: 'OWNER' | 'CUSTOMER') { this.tab.set(tab); this.load(); }

  load() {
    this.loading.set(true); this.error.set('');
    const params = new HttpParams().set('page', 1).set('pageSize', 100);
    const list$ = this.http.get<Envelope<ManagedAccount[]>>(this.endpoint, { params });
    const profiles$ = this.isAdmin && this.tab() === 'CUSTOMER'
      ? this.http.get<Envelope<Array<{ userId: string; phone: string | null }>>>('/api/v1/admin/customers/profiles')
      : of(null);
    forkJoin({ response: list$, profiles: profiles$ }).subscribe({
      next: ({ response, profiles }) => {
        const phones = new Map(profiles?.data.map(profile => [profile.userId, profile.phone]));
        this.accounts.set(profiles
          ? response.data.map(account => ({ ...account, phone: phones.get(account.id) ?? null }))
          : response.data);
        this.total.set(response.meta?.total ?? response.data.length); this.loading.set(false);
      },
      error: (error: unknown) => { this.loading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được danh sách tài khoản.')); },
    });
  }

  create() {
    if (this.isAdmin && this.temporaryPassword !== this.confirmPassword) {
      this.error.set('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    this.error.set(''); this.success.set(''); this.busy.set(true);
    this.http.post<Envelope<ManagedAccount>>(this.endpoint, { email: this.newEmail, displayName: this.newName, temporaryPassword: this.temporaryPassword }).subscribe({
      next: ({ data }) => { this.busy.set(false); this.newEmail = ''; this.newName = ''; this.temporaryPassword = ''; this.confirmPassword = ''; this.createOpen.set(false); this.success.set(`Đã tạo ${data.email}. Mật khẩu tạm cần được chuyển an toàn cho người dùng.`); this.load(); },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không tạo được tài khoản.')); },
    });
  }

  toggleActive(account: ManagedAccount) {
    this.error.set(''); this.success.set(''); this.busy.set(true);
    const statusPath = this.isAdmin ? `${encodeURIComponent(account.id)}/status` : encodeURIComponent(account.id);
    const url = `${this.endpoint}/${statusPath}`;
    this.http.patch<Envelope<ManagedAccount>>(url, this.isAdmin && this.tab() === 'CUSTOMER' ? { status: account.isActive ? 'LOCKED' : 'ACTIVE' } : { isActive: !account.isActive }).subscribe({
      next: ({ data }) => { this.busy.set(false); this.success.set(data.isActive ? 'Đã mở khóa tài khoản.' : 'Đã khóa tài khoản và thu hồi phiên.'); this.load(); },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không cập nhật được trạng thái.')); },
    });
  }

  beginEdit(account: ManagedAccount) { this.editingId.set(account.id); this.editingName = account.displayName; }

  saveName(account: ManagedAccount) {
    if (!this.editingName.trim()) return;
    this.busy.set(true); this.error.set('');
    this.http.patch<Envelope<ManagedAccount>>(`${this.endpoint}/${encodeURIComponent(account.id)}`, { displayName: this.editingName }).subscribe({
      next: () => { this.busy.set(false); this.editingId.set(''); this.success.set('Đã cập nhật tên hiển thị.'); this.load(); },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không cập nhật được tên.')); },
    });
  }

  resetPassword(account: ManagedAccount) {
    if (this.resetPasswordValue.length < 8) return;
    this.busy.set(true); this.error.set('');
    this.http.post<Envelope<{ success: boolean }>>(`${this.endpoint}/${encodeURIComponent(account.id)}/reset-password`, { temporaryPassword: this.resetPasswordValue }).subscribe({
      next: () => { this.busy.set(false); this.resetId.set(''); this.resetPasswordValue = ''; this.success.set('Đã đặt mật khẩu tạm. Phiên hiện tại đã bị thu hồi.'); this.load(); },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không đặt lại được mật khẩu.')); },
    });
  }
}
