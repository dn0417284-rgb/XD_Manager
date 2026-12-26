import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { NotificationFeed, NotificationItem } from './api';

@Injectable({ providedIn: 'root' })
export class NotificationsApi {
  private readonly http = inject(HttpClient);

  list(limit = 50) {
    return this.http.get<NotificationFeed>('/api/v1/notifications', { params: { limit } });
  }

  markRead(id: string) {
    return this.http.patch<NotificationItem>(
      `/api/v1/notifications/${encodeURIComponent(id)}/read`,
      {},
    );
  }

  markAllRead() {
    return this.http.patch<{ updated: number }>('/api/v1/notifications/read-all', {});
  }
}
