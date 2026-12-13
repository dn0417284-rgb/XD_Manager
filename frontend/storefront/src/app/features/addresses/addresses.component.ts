import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CustomerApi, type CustomerAddress } from '../../../../../shared/customer-api';
import { apiErrorMessage } from '../../../../../shared/auth-state';

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, RouterLinkActive],
  templateUrl: './addresses.component.html',
  styleUrl: './addresses.component.css',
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
