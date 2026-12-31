import { chatUrl } from './api-origin';
import { Component, effect, inject, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthState, apiErrorMessage } from './auth-state';
import { CustomerApi, type ChatConversation, type ChatMessage } from './customer-api';
import { io, type Socket } from 'socket.io-client';

interface MessageEvent { conversationId: string; message: ChatMessage }
interface ConversationEvent { conversationId: string; conversation: Partial<ChatConversation> }

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css',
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

  constructor() { if (this.ownerMode) this.loadInbox(); else if (this.auth.user()) this.loadCustomerConversation(); }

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

  retryCustomerConversation() {
    this.error.set('');
    this.loadCustomerConversation();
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
    this.socket = io(chatUrl(), { path: '/socket.io', auth: { accessToken: token }, reconnection: true, reconnectionDelay: 800, reconnectionDelayMax: 8000 });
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
