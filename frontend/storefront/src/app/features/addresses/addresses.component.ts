import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CustomerApi, type CustomerAddress } from '../../../../../shared/customer-api';
import { apiErrorMessage } from '../../../../../shared/auth-state';

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, RouterLinkActive],
  template: `
    <div class="account-page">
    <nav class="account-tabs" aria-label="Tài khoản của tôi">
      <a routerLink="/account" routerLinkActive="active">Hồ sơ</a>
      <a routerLink="/addresses" routerLinkActive="active">Địa chỉ nhận hàng</a>
      <a routerLink="/chat" routerLinkActive="active">Trao đổi với cửa hàng</a>
    </nav>
    <div class="account-content">
    <section class="page-heading page-heading-row">
      <div><h1>Địa chỉ nhận hàng</h1><p>Quản lý nơi cửa hàng giao đơn của bạn.</p></div>
      @if (!editing()) { <button type="button" (click)="newAddress()">Thêm địa chỉ</button> }
    </section>

    @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
    @if (saved()) { <p class="notice notice-success" role="status">Địa chỉ đã được lưu.</p> }
    @if (loading()) { <div class="skeleton-form" aria-label="Đang tải địa chỉ"><i></i><i></i><i></i></div> }

    @if (editing()) {
      <form class="surface form-stack address-form" (ngSubmit)="save()" #form="ngForm" novalidate>
        <div class="form-title"><h2>{{ editingId() ? 'Sửa địa chỉ' : 'Địa chỉ mới' }}</h2><button class="button-quiet" type="button" (click)="cancelEdit()">Hủy</button></div>
        <label for="recipient">Người nhận</label>
        <input id="recipient" name="recipient" [(ngModel)]="draft.recipient" required maxlength="120" autocomplete="name">
        <label for="addressPhone">Số điện thoại</label>
        <input id="addressPhone" name="phone" [(ngModel)]="draft.phone" required maxlength="32" type="tel" autocomplete="tel">
        <label for="addressText">Địa chỉ đầy đủ</label>
        <textarea id="addressText" name="addressText" [(ngModel)]="draft.addressText" required rows="3" maxlength="65535" autocomplete="street-address"></textarea>
        <label class="check-row"><input name="isDefault" type="checkbox" [(ngModel)]="draft.isDefault"> Đặt làm địa chỉ mặc định</label>
        <div class="form-actions"><button type="submit" [disabled]="saving() || form.invalid">{{ saving() ? 'Đang lưu…' : 'Lưu địa chỉ' }}</button></div>
      </form>
    }

    @if (!loading() && addresses().length === 0 && !editing()) {
      <section class="empty-state"><h2>Bạn chưa lưu địa chỉ</h2><p>Thêm địa chỉ để dùng lại khi đặt hàng.</p><button type="button" (click)="newAddress()">Thêm địa chỉ đầu tiên</button></section>
    }
    @if (!loading() && addresses().length > 0) {
      <div class="address-list">
        @for (address of addresses(); track address.id) {
          <article class="surface address-row">
            <div class="address-main">
              <div class="address-title"><h2>{{ address.recipient }}</h2>@if (address.isDefault) { <span class="status-label status-label-active">Mặc định</span> }</div>
              <p>{{ address.phone }}</p><p>{{ address.addressText }}</p>
              <small>Cập nhật {{ address.updatedAt | date:'dd/MM/yyyy':'':'vi' }}</small>
            </div>
            <div class="address-actions">
              @if (!address.isDefault) { <button class="button-secondary" type="button" [disabled]="saving()" (click)="setDefault(address)">Đặt mặc định</button> }
              <button class="button-secondary" type="button" (click)="editAddress(address)">Sửa</button>
              @if (confirmDeleteId() === address.id) {
                <span class="confirm-copy">Xóa địa chỉ này?</span>
                <button class="button-danger" type="button" [disabled]="saving()" (click)="deleteAddress(address)">Xác nhận xóa</button>
                <button class="button-quiet" type="button" (click)="confirmDeleteId.set('')">Hủy</button>
              } @else {
                <button class="button-quiet" type="button" (click)="confirmDeleteId.set(address.id)">Xóa</button>
              }
            </div>
          </article>
        }
      </div>
    }
    </div>
    </div>
  `,
})
export class AddressesComponent {
  private readonly api = inject(CustomerApi);
  readonly addresses = signal<CustomerAddress[]>([]); readonly loading = signal(true); readonly saving = signal(false);
  readonly editing = signal(false); readonly editingId = signal(''); readonly confirmDeleteId = signal('');
  readonly error = signal(''); readonly saved = signal(false);
  draft = { recipient: '', phone: '', addressText: '', isDefault: false };

  constructor() { this.load(); }

  newAddress() { this.editingId.set(''); this.draft = { recipient: '', phone: '', addressText: '', isDefault: false }; this.editing.set(true); this.saved.set(false); }
  editAddress(address: CustomerAddress) {
    this.editingId.set(address.id); this.draft = { recipient: address.recipient, phone: address.phone, addressText: address.addressText, isDefault: address.isDefault };
    this.editing.set(true); this.saved.set(false);
  }
  cancelEdit() { this.editing.set(false); this.editingId.set(''); this.error.set(''); }

  save() {
    this.error.set(''); this.saved.set(false); this.saving.set(true);
    const id = this.editingId();
    const request = id
      ? this.api.updateAddress(id, { ...this.draft, version: this.addresses().find((address) => address.id === id)?.version })
      : this.api.createAddress(this.draft);
    request.subscribe({
      next: () => { this.saving.set(false); this.editing.set(false); this.editingId.set(''); this.saved.set(true); this.load(); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không lưu được địa chỉ. Hãy thử lại.')); },
    });
  }

  setDefault(address: CustomerAddress) {
    this.error.set(''); this.saving.set(true);
    this.api.updateAddress(address.id, { isDefault: true, version: address.version }).subscribe({
      next: () => { this.saving.set(false); this.load(); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không đổi được địa chỉ mặc định.')); },
    });
  }

  deleteAddress(address: CustomerAddress) {
    this.error.set(''); this.saving.set(true);
    this.api.deleteAddress(address.id).subscribe({
      next: () => { this.saving.set(false); this.confirmDeleteId.set(''); this.load(); },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không xóa được địa chỉ.')); },
    });
  }

  private load() {
    this.loading.set(true);
    this.api.getAddresses().subscribe({
      next: ({ data }) => { this.addresses.set(data); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được địa chỉ. Hãy tải lại trang.')); },
    });
  }
}
