import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../../../../shared/auth-state';

interface RelayStatus { active: boolean; proxyUrl: string; ready: boolean }

@Component({
  standalone: true,
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
})
export class SettingsComponent {
  private readonly http = inject(HttpClient);
  private readonly endpoint = '/api/v1/admin/payment-relay';
  readonly state = signal<RelayStatus | null>(null);
  readonly saving = signal(false);
  readonly error = signal('');
  private version = 0;

  constructor() {
    void this.refresh();
    const timer = setInterval(() => {
      if (!document.hidden && !this.saving()) void this.refresh();
    }, 15000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private async refresh() {
    const version = ++this.version;
    try {
      const state = await firstValueFrom(this.http.get<RelayStatus>(this.endpoint));
      if (version === this.version) {
        this.state.set(state);
        this.error.set('');
      }
    } catch (e) {
      if (version !== this.version) return;
      this.state.set(null);
      this.error.set(apiErrorMessage(e, 'Không kiểm tra được cầu nối. Hệ thống sẽ tự thử lại.'));
    }
  }

  async toggle() {
    const state = this.state();
    if (!state || this.saving()) return;
    this.saving.set(true);
    this.version++;
    this.error.set('');
    try {
      const result = await firstValueFrom(this.http.post<Pick<RelayStatus, 'active' | 'proxyUrl'>>(
        this.endpoint, { active: !state.active },
      ));
      this.state.set({ ...state, ...result });
    } catch (e) {
      this.error.set(apiErrorMessage(e, 'Không đổi được cổng thanh toán. Vui lòng thử lại.'));
    } finally {
      this.saving.set(false);
    }
  }
}
