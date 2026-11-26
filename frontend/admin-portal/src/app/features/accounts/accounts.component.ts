import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { AuthState, apiErrorMessage } from '../../../../../shared/auth-state';

interface ManagedAccount { id: string; email: string; displayName: string; isActive: boolean; mustChangePassword: boolean; createdAt: string }
interface Envelope<T> { data: T; meta?: { page: number; pageSize: number; total: number } }

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="admin-feature-page admin-accounts-page" [class.account-admin-view]="isAdmin" [class.account-owner-view]="!isAdmin">
    <header class="admin-page-heading account-page-heading"><div><span class="admin-page-eyebrow">{{ isAdmin ? 'QUẢN TRỊ TÀI KHOẢN' : 'ĐỘI NGŨ CỬA HÀNG' }}</span><h1>{{ isAdmin ? 'Tài khoản OWNER' : 'Nhân viên kho' }}</h1><p>{{ isAdmin ? 'Tạo tài khoản quản lý cửa hàng và kiểm soát trạng thái truy cập.' : 'Quản lý tài khoản WAREHOUSE và hỗ trợ nhân viên trong quá trình đăng nhập.' }}</p></div><span class="account-role-chip"><i></i>{{ isAdmin ? 'ADMIN' : 'OWNER' }} · {{ isAdmin ? 'QUẢN LÝ OWNER' : 'QUẢN LÝ NHÂN VIÊN' }}</span></header>
    @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
    @if (success()) { <p class="notice notice-success" role="status">{{ success() }}</p> }

    <section class="account-stats" aria-label="Tổng quan tài khoản">
      <article><span class="account-stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M22 11h-6"/></svg></span><span><small>Tổng tài khoản</small><strong>{{ loading() ? '…' : total() }}</strong><em>Đang quản lý</em></span></article>
      <article><span class="account-stat-icon account-stat-active"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></svg></span><span><small>Đang hoạt động</small><strong>{{ loading() ? '…' : activeCount }}</strong><em>Trong trang hiện tại</em></span></article>
      <article><span class="account-stat-icon account-stat-password"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></span><span><small>Chờ đổi mật khẩu</small><strong>{{ loading() ? '…' : passwordSetupCount }}</strong><em>Trong trang hiện tại</em></span></article>
    </section>

    <section class="surface account-create">
      <div class="account-create-heading"><span class="account-create-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6M22 11h-6"/></svg></span><span><h2>Tạo tài khoản {{ isAdmin ? 'OWNER' : 'WAREHOUSE' }}</h2><small>{{ isAdmin ? 'Cấp quyền quản lý cửa hàng cho người phụ trách.' : 'Thêm nhân viên kho vào không gian vận hành.' }}</small></span></div>
      <form class="account-create-grid" (ngSubmit)="create()" #form="ngForm" novalidate>
        <label>Email<input name="newEmail" [(ngModel)]="newEmail" type="email" required email maxlength="254" autocomplete="off"></label>
        <label>Tên hiển thị<input name="newName" [(ngModel)]="newName" required maxlength="120" autocomplete="off"></label>
        <label>Mật khẩu tạm<input name="temporaryPassword" [(ngModel)]="temporaryPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>
        <button type="submit" [disabled]="busy() || form.invalid">{{ busy() ? 'Đang tạo…' : 'Tạo tài khoản' }}</button>
      </form>
      <p class="field-hint">Tài khoản hoạt động ngay và phải đổi mật khẩu tạm khi đăng nhập lần đầu.</p>
    </section>

    <section class="account-table-section">
      <div class="account-list-heading"><div><span class="admin-page-eyebrow">DANH SÁCH TÀI KHOẢN</span><h2>{{ isAdmin ? 'OWNER trong hệ thống' : 'Nhân viên kho' }}</h2><p>{{ loading() ? 'Đang tải danh sách…' : total() + ' tài khoản tổng cộng' }}</p></div><button class="button-secondary" type="button" (click)="load()" [disabled]="loading()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></svg>{{ loading() ? 'Đang tải…' : 'Làm mới' }}</button></div>
      @if (loading()) { <div class="skeleton-list" aria-label="Đang tải tài khoản"><i></i><i></i><i></i></div> }
      @if (!loading() && !error() && accounts().length === 0) { <div class="empty-state"><h3>Chưa có tài khoản</h3><p>Tạo tài khoản đầu tiên bằng biểu mẫu phía trên.</p></div> }
      @if (accounts().length) {
        <div class="table-wrap"><table class="account-table">
          <thead><tr><th scope="col">Người dùng</th><th scope="col">Thiết lập đăng nhập</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody>@for (account of accounts(); track account.id) {
            <tr>
              <td>
                <div class="managed-account"><span class="managed-account-avatar">{{ account.displayName.slice(0, 1).toUpperCase() }}</span>
                  @if (editingId() === account.id) {
                    <div class="managed-account-edit"><input [name]="'displayName-' + account.id" [(ngModel)]="editingName" maxlength="120" required><div class="inline-edit"><button class="button-secondary" type="button" [disabled]="busy()" (click)="saveName(account)">Lưu tên</button><button class="button-quiet" type="button" (click)="editingId.set('')">Hủy</button></div></div>
                  } @else { <span class="managed-account-details"><strong>{{ account.displayName }}</strong><small>{{ account.email }}</small></span> }
                </div>
              </td>
              <td><span class="account-password-state" [class.awaiting]="account.mustChangePassword"><i></i>{{ account.mustChangePassword ? 'Đổi mật khẩu lần đầu' : 'Đã thiết lập' }}</span></td>
              <td><span class="status-label" [class.status-label-active]="account.isActive" [class.status-label-inactive]="!account.isActive">{{ account.isActive ? 'Đang hoạt động' : 'Đã khóa' }}</span></td>
              <td>
                <div class="table-actions">
                  @if (isAdmin) {
                    <button class="button-secondary" type="button" [disabled]="busy()" (click)="toggleActive(account)">{{ account.isActive ? 'Khóa' : 'Mở khóa' }}</button>
                  } @else {
                    @if (editingId() !== account.id) { <button class="button-secondary" type="button" (click)="beginEdit(account)">Sửa tên</button> }
                    <button class="button-secondary" type="button" (click)="resetId.set(resetId() === account.id ? '' : account.id)">Đặt mật khẩu tạm</button>
                  }
                </div>
                @if (!isAdmin && resetId() === account.id) {
                  <form class="inline-reset" (ngSubmit)="resetPassword(account)" #resetForm="ngForm">
                    <label [for]="'reset-' + account.id">Mật khẩu tạm mới</label>
                    <input [id]="'reset-' + account.id" [name]="'reset-' + account.id" [(ngModel)]="resetPasswordValue" type="password" required minlength="8" maxlength="128" autocomplete="new-password">
                    <button class="button-secondary" type="submit" [disabled]="busy() || resetForm.invalid">Đặt lại</button>
                  </form>
                }
              </td>
            </tr>
          }</tbody>
        </table></div>
        <p class="table-count">{{ accounts().length }} tài khoản trong trang này@if (total() > accounts().length) { · tổng {{ total() }} }</p>
      }
    </section>
    </div>
  `,
})
export class AccountsComponent {
  private readonly http = inject(HttpClient); readonly auth = inject(AuthState);
  readonly isAdmin = this.auth.hasRole('ADMIN');
  readonly accounts = signal<ManagedAccount[]>([]); readonly loading = signal(true); readonly busy = signal(false);
  readonly error = signal(''); readonly success = signal(''); readonly total = signal(0);
  readonly editingId = signal(''); readonly resetId = signal('');
  newEmail = ''; newName = ''; temporaryPassword = ''; editingName = ''; resetPasswordValue = '';
  private get endpoint() { return this.isAdmin ? '/api/v1/admin/owners' : '/api/v1/staff'; }
  get activeCount() { return this.accounts().filter(account => account.isActive).length; }
  get passwordSetupCount() { return this.accounts().filter(account => account.mustChangePassword).length; }

  constructor() { this.load(); }

  load() {
    this.loading.set(true); this.error.set('');
    const params = new HttpParams().set('page', 1).set('pageSize', 100);
    this.http.get<Envelope<ManagedAccount[]>>(this.endpoint, { params }).subscribe({
      next: (response) => { this.accounts.set(response.data); this.total.set(response.meta?.total ?? response.data.length); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được danh sách tài khoản.')); },
    });
  }

  create() {
    this.error.set(''); this.success.set(''); this.busy.set(true);
    this.http.post<Envelope<ManagedAccount>>(this.endpoint, { email: this.newEmail, displayName: this.newName, temporaryPassword: this.temporaryPassword }).subscribe({
      next: ({ data }) => { this.busy.set(false); this.newEmail = ''; this.newName = ''; this.temporaryPassword = ''; this.success.set(`Đã tạo ${data.email}. Mật khẩu tạm cần được chuyển an toàn cho người dùng.`); this.load(); },
      error: (error: unknown) => { this.busy.set(false); this.error.set(apiErrorMessage(error, 'Không tạo được tài khoản.')); },
    });
  }

  toggleActive(account: ManagedAccount) {
    this.error.set(''); this.success.set(''); this.busy.set(true);
    const url = `${this.endpoint}/${encodeURIComponent(account.id)}/status`;
    this.http.patch<Envelope<ManagedAccount>>(url, { isActive: !account.isActive }).subscribe({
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
