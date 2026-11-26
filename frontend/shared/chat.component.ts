import { Component, effect, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthState, apiErrorMessage } from './auth-state';
import { CustomerApi, type ChatConversation, type ChatMessage } from './customer-api';
import { io, type Socket } from 'socket.io-client';

interface MessageEvent { conversationId: string; message: ChatMessage }
interface ConversationEvent { conversationId: string; conversation: Partial<ChatConversation> }

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe],
  template: `
    <section class="chat-page-heading" [class.admin-inbox-page-heading]="ownerMode">
      <div><h1>{{ ownerMode ? 'Tin nhắn khách hàng' : 'Trao đổi với cửa hàng' }}</h1><p>{{ ownerMode ? 'Hộp thư chung dành cho OWNER.' : 'XD Manager — đồng hành cùng công trình của bạn' }}</p></div>
      @if (ownerMode) { <span class="admin-inbox-connection" [class.connected]="connected()"><i></i>{{ connected() ? 'Đã kết nối' : 'Đang kết nối' }}</span> }
    </section>

    @if (ownerMode) {
      <section class="admin-inbox-overview" aria-label="Tổng quan hộp thư">
        <article><span class="admin-inbox-stat-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M7 10h10M7 14h6"/></svg></span><span><small>Hội thoại trên trang</small><strong>{{ inboxLoading() ? '…' : conversations().length }}</strong></span><em>{{ inboxTotal() }} tổng cộng</em></article>
        <article><span class="admin-inbox-stat-icon inbox-stat-open"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></svg></span><span><small>Đang mở</small><strong>{{ inboxLoading() ? '…' : openConversationCount }}</strong></span><em>Trong trang hiện tại</em></article>
        <article><span class="admin-inbox-stat-icon inbox-stat-unread"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v12H8l-4 4zM8 9h8M8 13h5"/></svg></span><span><small>Tin chưa đọc</small><strong>{{ inboxLoading() ? '…' : unreadConversationCount }}</strong></span><em>Từ các hội thoại đang tải</em></article>
      </section>
    }

    @if (error()) { <p class="notice notice-error" role="alert">{{ error() }}</p> }
    @if (ownerMode) {
      <div class="chat-workspace" [class.thread-open]="!!activeConversation()">
        <aside class="inbox-panel" aria-label="Danh sách hội thoại">
          <div class="inbox-heading"><div><h2>Hộp thư</h2><small>{{ inboxTotal() }} hội thoại</small></div><button class="button-quiet" type="button" (click)="loadInbox()" [disabled]="inboxLoading()" aria-label="Làm mới hộp thư"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3"/></svg>Làm mới</button></div>
          @if (inboxLoading()) { <div class="skeleton-list" aria-label="Đang tải hộp thư"><i></i><i></i><i></i></div> }
          @if (!inboxLoading() && conversations().length === 0) { <div class="admin-inbox-empty"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M8 10h8M8 14h5"/></svg></span><strong>Hộp thư đang trống</strong><p>Hội thoại của khách hàng sẽ xuất hiện tại đây.</p></div> }
          <div class="conversation-list">
            @for (conversation of conversations(); track conversation.id) {
              <button class="conversation-entry" [class.selected]="activeConversation()?.id === conversation.id" type="button" (click)="openConversation(conversation)">
                <span class="entry-avatar" aria-hidden="true">{{ (conversation.customerName || 'K').slice(0, 1).toUpperCase() }}</span>
                <span class="entry-content"><span class="entry-top"><strong>{{ conversation.customerName || 'Khách hàng' }}</strong><span class="status-dot" [class.closed]="conversation.status === 'CLOSED'" [attr.aria-label]="conversation.status === 'CLOSED' ? 'Đã đóng' : 'Đang mở'"></span></span>
                  <span class="entry-meta">{{ conversation.lastMessageAt ? (conversation.lastMessageAt | date:'HH:mm · dd/MM':'':'vi') : 'Chưa có tin nhắn' }}</span>
                  <span class="entry-bottom"><span>{{ conversation?.status === 'CLOSED' ? 'Đã đóng' : 'Đang mở' }}</span>@if (conversation.unreadCount) { <b class="unread-badge">{{ conversation.unreadCount > 99 ? '99+' : conversation.unreadCount }}</b> }</span></span>
              </button>
            }
          </div>
          @if (inboxTotal() > inboxPageSize) {
            <div class="inbox-pagination" aria-label="Trang hộp thư">
              <button class="button-secondary" type="button" [disabled]="inboxLoading() || inboxPage() <= 1" (click)="loadInbox(inboxPage() - 1)">Trước</button>
              <span>Trang {{ inboxPage() }} / {{ totalInboxPages() }}</span>
              <button class="button-secondary" type="button" [disabled]="inboxLoading() || inboxPage() >= totalInboxPages()" (click)="loadInbox(inboxPage() + 1)">Sau</button>
            </div>
          }
        </aside>

        <section class="thread-panel" aria-label="Nội dung hội thoại">
          @if (activeConversation(); as conversation) {
            <header class="thread-heading">
              <button class="mobile-back button-quiet" type="button" (click)="closeMobileThread()">← Hộp thư</button>
              <div><h2 style="font-size: 0.85rem; font-weight: 600">{{ conversation.customerName || 'Khách hàng' }}</h2><p style="font-size: 0.75rem;">{{ conversation?.status === 'CLOSED' ? 'Đã đóng' : 'Đang mở' }} · {{ conversation.lastMessageAt ? (conversation.lastMessageAt | date:'dd/MM/yyyy':'':'vi') : 'Mới bắt đầu' }}</p></div>
              <button class="button-secondary" style="font-size: 0.7rem; padding: 5px;" type="button" [disabled]="statusSaving()" (click)="toggleStatus()">{{ statusSaving() ? 'Đang lưu…' : conversation.status === 'CLOSED' ? 'Mở lại' : 'Đóng hội thoại' }}</button>
            </header>
            <div class="message-list" #messageList aria-live="polite" aria-relevant="additions text">
              @if (hasOlder()) { <button class="load-older" type="button" [disabled]="historyLoading()" (click)="loadOlder()">{{ historyLoading() ? 'Đang tải…' : 'Tải tin cũ hơn' }}</button> }
              @if (historyLoading() && messages().length === 0) { <div class="skeleton-list" aria-label="Đang tải tin nhắn"><i></i><i></i><i></i></div> }
              @for (message of messages(); track message.id) {
                <article class="message-row" [class.message-own]="message.senderId === auth.user()?.id">
                  <div class="message-bubble">
                    @if (message.body) { <p>{{ message.body }}</p> }
                    @if (message.attachments.length) {
                      <div class="message-images">
                        @for (file of message.attachments; track file.id) {
                          @if (imageUrls()[file.id]) { <img [src]="imageUrls()[file.id]" [alt]="'Ảnh đính kèm trong tin nhắn ' + message.sequence"> }
                          @else { <span class="image-placeholder">Đang tải ảnh…</span> }
                        }
                      </div>
                    }
                    <footer><span>{{ message.senderId === auth.user()?.id ? 'Bạn' : ownerMode ? 'Khách hàng' : 'Cửa hàng' }}</span><time>{{ message.createdAt | date:'HH:mm':'':'vi' }}</time></footer>
                  </div>
                </article>
              } @empty {
                @if (!historyLoading()) { <div class="chat-empty"><h3>Bắt đầu trao đổi</h3><p>Gửi câu hỏi để cửa hàng hỗ trợ bạn.</p></div> }
              }
            </div>
            <form class="composer" (ngSubmit)="send()">
              <label class="sr-only" for="messageText">Nội dung tin nhắn</label>
              <textarea id="messageText" name="messageText" [(ngModel)]="draft" maxlength="4000" rows="2" placeholder="Viết tin nhắn…" [disabled]="sending()"></textarea>
              <div class="composer-footer">
                <div class="composer-tools">
                  <label class="attach-control" for="chatImages">Đính kèm ảnh</label>
                  <input id="chatImages" class="sr-only" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" multiple (change)="selectImages($event)">
                  @if (selectedImages().length) { <span>{{ selectedImages().length }} ảnh · {{ selectedImages().map(file => file.name).join(', ') }}</span> }
                  <small>{{ draft.length }}/4000</small>
                </div>
                <button style="font-size: 0.85rem" type="submit" [disabled]="sending() || (!draft.trim() && selectedImages().length === 0)">{{ sending() ? 'Đang gửi…' : 'Gửi tin' }}</button>
              </div>
            </form>
          } @else {
            <div class="thread-empty admin-thread-empty"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-3 2V11.5A8.5 8.5 0 0 1 9.5 3h3a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M8 10h8M8 14h5"/></svg></span><h2>Chọn một hội thoại</h2><p>Chọn khách hàng trong hộp thư để xem lịch sử và phản hồi.</p></div>
          }
        </section>
      </div>
    } @else {
      <section class="contact-page">
        @if (customerLoading()) { <div class="skeleton-form" aria-label="Đang mở hội thoại"><i></i><i></i><i></i></div> }
        @let conversation = activeConversation();
        <section class="customer-contact-card">
          <aside class="contact-intro">
            <span class="contact-intro-icon" aria-hidden="true">☏</span><p class="contact-eyebrow">ĐỒNG HÀNH CÙNG BẠN</p><h2>Trao đổi dễ dàng.<br>Chọn vật liệu an tâm.</h2>
            <p class="contact-intro-copy">Chuẩn bị câu hỏi về vật liệu, số lượng và địa chỉ công trình ngay tại đây.</p>
            <div class="contact-preview-note"><strong>◇ Hội thoại của bạn</strong><p>Tin nhắn và ảnh sẽ được lưu trong lịch sử trao đổi với cửa hàng.</p></div>
            <p class="contact-privacy-note">Không gửi thông tin thanh toán hoặc dữ liệu nhạy cảm trong cuộc trò chuyện.</p>
          </aside>
          <section class="customer-chat-shell">
            <header class="thread-heading customer-thread-heading"><span class="contact-store-avatar">XD</span><div class="contact-store-title"><h2>Tư vấn XD Manager</h2><p>{{ conversation?.status === 'CLOSED' ? 'Đã đóng · tin nhắn mới sẽ mở lại cuộc trao đổi' : 'Trao đổi về sản phẩm và việc hỗ trợ đơn hàng' }}</p></div><span class="contact-connection" [class.is-connected]="connected()"><i></i>{{ connected() ? 'Đã kết nối' : 'Đang kết nối lại' }}</span></header>
            <div class="message-list customer-message-list" #messageList aria-live="polite" aria-relevant="additions text">
              <article class="contact-welcome"><p class="contact-eyebrow">LỜI CHÀO</p><p>Chào bạn! Bạn cần tư vấn xi măng, sắt thép hay gạch xây? Hãy chia sẻ loại vật liệu và số lượng dự kiến cho công trình.</p><small>Đội ngũ XD Manager sẵn sàng hỗ trợ bạn.</small></article>
              @if (hasOlder()) { <button class="load-older" type="button" [disabled]="historyLoading()" (click)="loadOlder()">{{ historyLoading() ? 'Đang tải…' : 'Tải tin cũ hơn' }}</button> }
              @if (historyLoading() && messages().length === 0) { <div class="skeleton-list"><i></i><i></i><i></i></div> }
              @for (message of messages(); track message.id) { <article class="message-row" [class.message-own]="message.senderId === auth.user()?.id"><div class="message-bubble">@if (message.body) { <p>{{ message.body }}</p> }@if (message.attachments.length) { <div class="message-images">@for (file of message.attachments; track file.id) { @if (imageUrls()[file.id]) { <img [src]="imageUrls()[file.id]" [alt]="'Ảnh đính kèm trong tin nhắn ' + message.sequence"> } @else { <span class="image-placeholder">Đang tải ảnh…</span> } }</div> }<footer><span>{{ message.senderId === auth.user()?.id ? 'Bạn' : 'Cửa hàng' }}</span><time>{{ message.createdAt | date:'HH:mm':'':'vi' }}</time></footer></div></article> } @empty { @if (!historyLoading()) { <div class="chat-empty"><h3>Bạn cần cửa hàng hỗ trợ?</h3><p>Gửi câu hỏi hoặc ảnh để bắt đầu cuộc trao đổi.</p></div> } }
            </div>
            <form class="composer customer-composer" (ngSubmit)="send()"><div class="contact-suggestions" aria-label="Câu hỏi gợi ý"><button type="button" (click)="useSuggestion('Tôi cần tư vấn chọn vật liệu')">Tôi cần tư vấn chọn vật liệu</button><button type="button" (click)="useSuggestion('Tôi muốn hỏi phí giao hàng')">Tôi muốn hỏi phí giao hàng</button><button type="button" (click)="useSuggestion('Tôi cần báo giá theo số lượng')">Tôi cần báo giá theo số lượng</button></div>
              <label class="sr-only" for="customerMessage">Nội dung tin nhắn</label><textarea id="customerMessage" name="customerMessage" [(ngModel)]="draft" maxlength="4000" rows="2" placeholder="Nhập câu hỏi của bạn..." [disabled]="sending()"></textarea>
              <div class="composer-footer"><div class="composer-tools"><label class="attach-control" for="customerImages">Đính kèm ảnh</label><input id="customerImages" class="sr-only" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" multiple (change)="selectImages($event)">@if (selectedImages().length) { <span>{{ selectedImages().length }} ảnh đã chọn</span> }<small>{{ draft.length }}/4000</small></div><button type="submit" style="margin-top: 20px" [disabled]="sending() || (!draft.trim() && selectedImages().length === 0)">{{ sending() ? 'Đang gửi…' : 'Gửi tin →' }}</button></div></form>
            <p class="contact-chat-footnote">Bạn có thể gửi câu hỏi và ảnh để cửa hàng hỗ trợ. Nội dung được lưu trong lịch sử hội thoại.</p>
          </section>
        </section>
      </section>
    }
  `,
})
export class ChatComponent implements OnDestroy {
  readonly auth = inject(AuthState);
  private readonly api = inject(CustomerApi);
  private readonly route = inject(ActivatedRoute);
  readonly ownerMode = this.route.snapshot.data['ownerMode'] === true;
  readonly conversations = signal<ChatConversation[]>([]); readonly activeConversation = signal<ChatConversation | null>(null);
  readonly messages = signal<ChatMessage[]>([]); readonly imageUrls = signal<Record<string, string>>({});
  readonly selectedImages = signal<File[]>([]); readonly connected = signal(false); readonly error = signal('');
  readonly inboxLoading = signal(false); readonly customerLoading = signal(false); readonly historyLoading = signal(false);
  readonly hasOlder = signal(false); readonly sending = signal(false); readonly statusSaving = signal(false);
  readonly inboxPage = signal(1); readonly inboxTotal = signal(0); readonly inboxPageSize = 50;
  readonly totalInboxPages = () => Math.max(1, Math.ceil(this.inboxTotal() / this.inboxPageSize));
  get openConversationCount() { return this.conversations().filter(item => item.status === 'OPEN').length; }
  get unreadConversationCount() { return this.conversations().reduce((sum, item) => sum + item.unreadCount, 0); }
  draft = '';
  useSuggestion(text: string) { this.draft = text; }
  private socket?: Socket;
  private readonly socketEffect = effect(() => {
    const token = this.auth.accessToken();
    if (token) this.connect(token); else this.disconnect();
  });

  constructor() { if (this.ownerMode) this.loadInbox(); else this.loadCustomerConversation(); }

  ngOnDestroy() {
    this.disconnect();
    for (const url of Object.values(this.imageUrls())) URL.revokeObjectURL(url);
    this.socketEffect.destroy();
  }

  loadInbox(page = this.inboxPage()) {
    this.inboxLoading.set(true);
    this.api.ownerInbox(page, this.inboxPageSize).subscribe({
      next: ({ data, meta }) => { this.conversations.set(data); this.inboxTotal.set(meta.total); this.inboxPage.set(meta.page); this.inboxLoading.set(false); },
      error: (error: unknown) => { this.inboxLoading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được hộp thư.')); },
    });
  }

  openConversation(conversation: ChatConversation) {
    this.activeConversation.set(conversation); this.messages.set([]); this.draft = ''; this.selectedImages.set([]); this.error.set(''); this.historyLoading.set(true);
    this.loadNewest(conversation);
  }

  closeMobileThread() { this.activeConversation.set(null); }

  loadOlder() {
    const conversation = this.activeConversation(); const first = this.messages()[0];
    if (!conversation || !first || this.historyLoading()) return;
    this.historyLoading.set(true);
    this.api.history(conversation.id, { beforeSequence: first.sequence }).subscribe({
      next: ({ data, meta }) => {
        if (this.activeConversation()?.id !== conversation.id) return;
        this.messages.update((rows) => this.mergeMessages([...data, ...rows])); this.hasOlder.set(meta.hasMore); this.historyLoading.set(false); this.loadMessageImages(data);
      },
      error: (error: unknown) => { if (this.activeConversation()?.id !== conversation.id) return; this.historyLoading.set(false); this.error.set(apiErrorMessage(error, 'Không tải thêm được lịch sử.')); },
    });
  }

  selectImages(event: Event) {
    const input = event.target as HTMLInputElement; const files = Array.from(input.files ?? []); input.value = '';
    if (files.length > 5) { this.error.set('Mỗi tin nhắn gửi tối đa 5 ảnh.'); return; }
    const valid = files.every((file) => ['image/jpeg', 'image/png'].includes(file.type) && file.size > 0 && file.size <= 5 * 1024 * 1024);
    if (!valid) { this.error.set('Chỉ nhận JPG/JPEG hoặc PNG, tối đa 5 MB mỗi ảnh.'); return; }
    this.error.set(''); this.selectedImages.set(files);
  }

  send() {
    const conversation = this.activeConversation(); const body = this.draft;
    const files = this.selectedImages();
    if (!conversation || this.sending() || (!body.trim() && !files.length)) return;
    if (body.length > 4000 || (files.length && files.reduce((sum, file) => sum + file.size, 0) > 25 * 1024 * 1024)) {
      this.error.set('Tin nhắn vượt giới hạn nội dung hoặc tổng dung lượng ảnh.'); return;
    }
    this.sending.set(true); this.error.set('');
    const request = files.length
      ? this.api.sendImages(conversation.id, crypto.randomUUID(), body, files)
      : this.api.sendText(conversation.id, crypto.randomUUID(), body);
    request.subscribe({
      next: ({ data }) => {
        this.sending.set(false);
        if (this.activeConversation()?.id !== conversation.id) return;
        this.appendMessage(data); this.draft = ''; this.selectedImages.set([]);
        this.loadMessageImages([data]); this.markRead(conversation.id, data.sequence);
        if (conversation.status === 'CLOSED' && !this.ownerMode) this.updateConversation({ ...conversation, status: 'OPEN' });
      },
      error: (error: unknown) => { this.sending.set(false); if (this.activeConversation()?.id === conversation.id) this.error.set(apiErrorMessage(error, 'Tin nhắn chưa gửi được. Nội dung vẫn còn để bạn thử lại.')); },
    });
  }

  toggleStatus() {
    const current = this.activeConversation(); if (!current || !this.ownerMode) return;
    const status = current.status === 'CLOSED' ? 'OPEN' : 'CLOSED'; this.statusSaving.set(true); this.error.set('');
    this.api.setConversationStatus(current.id, status).subscribe({
      next: ({ data }) => { this.statusSaving.set(false); this.updateConversation({ ...current, ...data }); },
      error: (error: unknown) => { this.statusSaving.set(false); this.error.set(apiErrorMessage(error, 'Không cập nhật được trạng thái hội thoại.')); },
    });
  }

  private loadCustomerConversation() {
    this.customerLoading.set(true);
    this.api.customerConversation().subscribe({
      next: ({ data }) => { this.activeConversation.set(data); this.customerLoading.set(false); this.loadNewest(data); },
      error: (error: unknown) => { this.customerLoading.set(false); this.error.set(apiErrorMessage(error, 'Không mở được cuộc trao đổi.')); },
    });
  }

  private loadNewest(conversation: ChatConversation) {
    this.historyLoading.set(true);
    this.api.history(conversation.id, { beforeSequence: conversation.lastSequence + 1 }).subscribe({
      next: ({ data, meta }) => {
        if (this.activeConversation()?.id !== conversation.id) return;
        this.messages.set(data); this.hasOlder.set(meta.hasMore); this.historyLoading.set(false); this.loadMessageImages(data);
        const newest = data.at(-1)?.sequence ?? 0; if (newest > 0) this.markRead(conversation.id, newest);
        else if (conversation.unreadCount) this.markRead(conversation.id, 0);
      },
      error: (error: unknown) => { if (this.activeConversation()?.id !== conversation.id) return; this.historyLoading.set(false); this.error.set(apiErrorMessage(error, 'Không tải được lịch sử chat.')); },
    });
  }

  private markRead(conversationId: string, sequence: number) {
    const conversation = this.conversations().find((item) => item.id === conversationId) ?? this.activeConversation();
    if (!conversation || conversation.id !== conversationId) return;
    this.api.markRead(conversationId, sequence).subscribe({
      next: ({ data }) => this.updateConversation({ ...conversation, unreadCount: data.unreadCount }),
      error: () => undefined,
    });
  }

  private connect(token: string) {
    this.disconnect();
    this.socket = io('/chat', { path: '/socket.io', auth: { accessToken: token }, reconnection: true, reconnectionDelay: 800, reconnectionDelayMax: 8000 });
    this.socket.on('connect', () => this.connected.set(true));
    this.socket.on('disconnect', () => this.connected.set(false));
    this.socket.on('connect_error', () => this.connected.set(false));
    this.socket.on('message.created', (event: MessageEvent) => this.onMessageCreated(event));
    this.socket.on('conversation.updated', (event: ConversationEvent) => this.onConversationUpdated(event));
    this.socket.on('read.updated', (read: { conversationId: string; unreadCount: number }) => {
      const current = this.conversations().find((item) => item.id === read.conversationId);
      if (current) this.updateConversation({ ...current, unreadCount: read.unreadCount });
      const active = this.activeConversation();
      if (active?.id === read.conversationId) this.activeConversation.set({ ...active, unreadCount: read.unreadCount });
    });
  }

  private disconnect() { this.socket?.removeAllListeners(); this.socket?.disconnect(); this.socket = undefined; this.connected.set(false); }

  private onMessageCreated(event: MessageEvent) {
    if (!event?.conversationId || !event.message) return;
    if (this.ownerMode) {
      this.loadInbox();
      if (this.activeConversation()?.id === event.conversationId) this.refreshAfter(event.conversationId);
      return;
    }
    if (this.activeConversation()?.id === event.conversationId) this.refreshAfter(event.conversationId);
  }

  private refreshAfter(conversationId: string) {
    const after = this.messages().at(-1)?.sequence ?? 0;
    this.api.history(conversationId, { afterSequence: after }).subscribe({
      next: ({ data }) => {
        if (this.activeConversation()?.id !== conversationId) return;
        this.messages.update((rows) => this.mergeMessages([...rows, ...data])); this.loadMessageImages(data); const last = data.at(-1)?.sequence; if (last) this.markRead(conversationId, last);
      },
      error: () => undefined,
    });
  }

  private onConversationUpdated(event: ConversationEvent) {
    if (!event?.conversationId || !event.conversation) return;
    const current = this.conversations().find((item) => item.id === event.conversationId);
    if (current) this.updateConversation({ ...current, ...event.conversation });
    const active = this.activeConversation();
    if (active?.id === event.conversationId) this.activeConversation.set({ ...active, ...event.conversation });
  }

  private updateConversation(conversation: ChatConversation) {
    this.activeConversation.update((active) => active?.id === conversation.id ? { ...active, ...conversation } : active);
    this.conversations.update((items) => items.map((item) => item.id === conversation.id ? { ...item, ...conversation } : item));
  }

  private appendMessage(message: ChatMessage) { this.messages.update((rows) => this.mergeMessages([...rows, message])); }
  private mergeMessages(rows: ChatMessage[]) { return [...new Map(rows.map((row) => [row.sequence, row])).values()].sort((a, b) => a.sequence - b.sequence); }

  private loadMessageImages(messages: ChatMessage[]) {
    for (const file of messages.flatMap((message) => message.attachments)) {
      if (this.imageUrls()[file.id]) continue;
      this.api.loadPrivateImage(file.id).subscribe({
        next: (blob) => this.imageUrls.update((current) => ({ ...current, [file.id]: URL.createObjectURL(blob) })),
        error: () => this.error.set('Không tải được ảnh đính kèm. Hãy kiểm tra phiên đăng nhập rồi thử lại.'),
      });
    }
  }
}
