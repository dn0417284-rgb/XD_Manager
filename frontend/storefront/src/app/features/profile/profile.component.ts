import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CustomerApi, type CustomerProfile } from '../../../../../shared/customer-api';
import { AuthState, apiErrorMessage } from '../../../../../shared/auth-state';

@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css',
})
export class ProfileComponent {
  private readonly api = inject(CustomerApi);
  readonly auth = inject(AuthState);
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
