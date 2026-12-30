import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthState } from '../../../../../shared/auth-state';

@Component({
  selector: 'app-admin-profile',
  imports: [RouterLink],
  template: `
    @if (auth.user(); as user) {
      <section class="surface">
        <h1>Thông tin cá nhân</h1>
        <div class="avatar-editor">
          <div class="avatar">
            @if (preview() || user.avatar; as image) {
              <img [src]="image" alt="Ảnh đại diện" />
            } @else { {{ user.displayName.slice(0, 1).toUpperCase() }} }
          </div>
          <div>
            <input #picker hidden type="file" accept="image/jpeg,image/png,image/webp" (change)="choose(picker)" />
            <div class="controls">
              <button class="button-secondary" type="button" [disabled]="busy()" (click)="picker.click()">Chọn ảnh</button>
              @if (preview()) {
                <button class="button-primary" type="button" [disabled]="busy()" (click)="save()">Lưu ảnh</button>
                <button class="button-secondary" type="button" [disabled]="busy()" (click)="reset()">Hủy</button>
              }
            </div>
            <small>JPG, PNG hoặc WebP · Tối đa 10 MB</small>
          </div>
        </div>
        <div role="status" [class.error]="error()">{{ error() || status() }}</div>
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
    .avatar-editor, .controls { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem; }
    .avatar-editor { margin: 1.5rem 0 .6rem; gap: 1rem; }
    .avatar { display: grid; place-items: center; width: 5rem; height: 5rem; border-radius: 50%; overflow: hidden; background: #fff3ec; color: var(--action); font-size: 2rem; }
    img { width: 100%; height: 100%; object-fit: cover; }
    small { display: block; margin-top: .5rem; color: var(--muted); }
    .error { color: #b42318; }
    dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1rem; margin: 1.5rem 0; }
    dt { color: var(--muted); }
    dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
    a { color: var(--action); font-weight: 600; }
  `,
})
export class ProfileComponent {
  readonly auth = inject(AuthState);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly preview = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly status = signal('');

  reset() {
    this.preview.set('');
    this.error.set('');
    this.status.set('');
  }

  async choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy()) return;
    this.reset();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      this.error.set('Hãy chọn ảnh JPG, PNG hoặc WebP không quá 10 MB.');
      return;
    }
    this.busy.set(true);
    const id = this.auth.user()?.id;
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      if (this.destroyRef.destroyed || id !== this.auth.user()?.id) return;
      const side = Math.min(bitmap.width, bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error();
      context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
      for (const quality of [0.9, 0.75, 0.55]) {
        const image = canvas.toDataURL('image/webp', quality);
        if (image.startsWith('data:image/webp;base64,') && image.length <= 96000) {
          this.preview.set(image);
          return;
        }
      }
      this.error.set('Không thể nén ảnh. Hãy chọn ảnh khác.');
    } catch {
      this.error.set('Không đọc được ảnh. Hãy chọn ảnh khác.');
    } finally {
      bitmap?.close();
      this.busy.set(false);
    }
  }

  async save() {
    const avatar = this.preview();
    const id = this.auth.user()?.id;
    if (!avatar || !id || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.status.set('Đang lưu ảnh…');
    try {
      const result = await firstValueFrom(this.http.patch<{ data: { avatar: string } }>('/api/v1/me', { avatar }));
      if (result.data.avatar !== avatar) throw new Error();
      this.auth.user.update(user => user?.id === id ? { ...user, avatar } : user);
      this.preview.set('');
      this.status.set('Đã lưu ảnh đại diện.');
    } catch {
      this.status.set('');
      this.error.set('Không lưu được ảnh đại diện. Hãy thử lại.');
    } finally {
      this.busy.set(false);
    }
  }
}
