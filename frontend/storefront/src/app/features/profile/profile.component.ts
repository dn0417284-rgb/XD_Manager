import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AvatarService } from '../../core/avatar.service';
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
  private readonly destroyRef = inject(DestroyRef);
  readonly avatar = inject(AvatarService);
  readonly readingImage = signal(false);
  readonly auth = inject(AuthState);
  readonly loading = signal(true); readonly saving = signal(false); readonly saved = signal(false); readonly error = signal('');
  readonly profile = signal<CustomerProfile | null>(null);
  name = ''; phone = '';

  constructor() {
    this.destroyRef.onDestroy(() => this.avatar.discard());
    this.load();
  }

  private get detailsChanged() {
    const original = this.profile();
    return !!original && (this.name.trim() !== original.name.trim() || this.phone !== (original.phone ?? ''));
  }

  get hasChanges() {
    return this.detailsChanged || this.avatar.changed();
  }

  async selectAvatar(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.saving() || this.readingImage()) return;
    this.saved.set(false);
    this.error.set('');
    if (!file.type.startsWith('image/')) {
      this.error.set('Vui lòng chọn một tệp ảnh.');
      return;
    }

    const userId = this.auth.user()?.id;
    this.readingImage.set(true);
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      if (this.destroyRef.destroyed || userId !== this.auth.user()?.id) return;
      const side = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
      this.avatar.image.set(canvas.toDataURL('image/webp', 0.9));
    } catch {
      this.error.set('Không đọc được ảnh. Hãy chọn ảnh JPG, PNG hoặc WebP khác.');
    } finally {
      bitmap?.close();
      this.readingImage.set(false);
    }
  }

  save() {
    if (!this.hasChanges || !this.name.trim() || this.readingImage() || this.saving()) return;
    this.error.set('');
    this.saved.set(false);
    if (!this.detailsChanged) {
      this.finishSave();
      return;
    }
    this.saving.set(true);
    this.api.updateProfile({ name: this.name.trim(), phone: this.phone || null }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        this.profile.set(data);
        this.name = data.name;
        this.phone = data.phone ?? '';
        this.finishSave();
      },
      error: (error: unknown) => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không lưu được hồ sơ. Hãy thử lại.')); },
    });
  }

  private finishSave() {
    this.saving.set(false);
    try {
      this.avatar.save();
      this.saved.set(true);
    } catch {
      this.error.set('Không lưu được ảnh đại diện. Hãy kiểm tra dung lượng và quyền lưu trữ của trình duyệt.');
    }
  }

  private load() {
    this.loading.set(true); this.error.set('');
    this.api.getProfile().subscribe({
      next: ({ data }) => { this.profile.set(data); this.name = data.name; this.phone = data.phone ?? ''; this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được hồ sơ. Hãy tải lại trang.')); },
    });
  }
}
