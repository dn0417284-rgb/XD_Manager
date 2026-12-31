import { DatePipe } from '@angular/common';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NotificationItem } from './api';
import { AuthState } from './auth-state';
import { NotificationsApi } from './notifications-api';

// Chuông thông báo dùng chung cho storefront và admin-portal: tự động làm mới mỗi 15 giây.
const POLL_INTERVAL_MS = 15_000;

@Component({
  selector: 'app-notification-bell',
  imports: [DatePipe],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.css',
})
export class NotificationBellComponent implements OnInit, OnDestroy {
  private readonly api = inject(NotificationsApi);
  private readonly auth = inject(AuthState);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = signal(0);
  readonly open = signal(false);
  private timer?: ReturnType<typeof setInterval>;

  ngOnInit() {
    this.refresh();
    this.timer = setInterval(() => this.refresh(), POLL_INTERVAL_MS);
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  toggle() {
    const next = !this.open();
    this.open.set(next);
    if (next) this.refresh();
  }

  close() {
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  // Bấm vào một dòng: đánh dấu đã đọc rồi chuyển tới trang chi tiết tương ứng.
  openItem(item: NotificationItem) {
    if (!item.isRead) {
      this.api.markRead(item.id).subscribe({
        next: () => {
          this.notifications.update((list) => list.map((row) => (row.id === item.id ? { ...row, isRead: true } : row)));
          this.unreadCount.update((count) => Math.max(0, count - 1));
        },
        error: () => undefined,
      });
    }
    this.close();
    if (item.link) void this.router.navigateByUrl(item.link);
  }

  markAllRead() {
    if (this.unreadCount() === 0) return;
    this.api.markAllRead().subscribe({
      next: () => {
        this.notifications.update((list) => list.map((row) => ({ ...row, isRead: true })));
        this.unreadCount.set(0);
      },
      error: () => undefined,
    });
  }

  // Tải danh sách thông báo và số chưa đọc; lỗi được bỏ qua để chuông không làm phiền người dùng.
  private refresh() {
    if (!this.auth.user()) return;
    this.api.list().subscribe({
      next: (feed) => {
        this.notifications.set(feed.data);
        this.unreadCount.set(feed.unreadCount);
      },
      error: () => undefined,
    });
  }
}
