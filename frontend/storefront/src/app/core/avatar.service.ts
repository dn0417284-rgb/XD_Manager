import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { AuthState } from '../../../../shared/auth-state';

@Injectable({ providedIn: 'root' })
export class AvatarService {
  private readonly auth = inject(AuthState);
  private readonly key = computed(() => {
    const id = this.auth.user()?.id;
    return id ? 'xd.avatar.' + id : null;
  });
  private readonly saved = linkedSignal(() => {
    const key = this.key();
    try {
      return key ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  });
  readonly image = linkedSignal(() => {
    this.key();
    return this.saved();
  });
  readonly changed = computed(() => this.image() !== this.saved());

  save() {
    const key = this.key();
    const image = this.image();
    if (!key || !image || !this.changed()) return;
    localStorage.setItem(key, image);
    this.saved.set(image);
  }

  discard() {
    this.image.set(this.saved());
  }
}
