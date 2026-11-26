import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface ApiEnvelope<T> { data: T; requestId?: string }
export interface CustomerProfile { id: string; name: string; phone: string | null; version: number }
export interface CustomerAddress {
  id: string; recipient: string; phone: string; addressText: string; providerAddressCodes: Record<string, unknown> | null;
  isDefault: boolean; version: number; createdAt: string; updatedAt: string;
}
export interface ChatConversation {
  id: string; customerId: string; customerName?: string; status: 'OPEN' | 'CLOSED'; lastSequence: number;
  lastMessageAt: string | null; unreadCount: number; createdAt: string; updatedAt: string;
}
export interface ChatAttachment { id: string; mime: string; size: number; url: string }
export interface ChatMessage {
  id: string; conversationId: string; sequence: number; senderId: string; clientMessageId: string;
  type: 'TEXT' | 'IMAGE'; body: string; attachments: ChatAttachment[]; createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class CustomerApi {
  private readonly http = inject(HttpClient);

  getProfile() { return this.http.get<ApiEnvelope<CustomerProfile>>('/api/v1/customers/me'); }
  updateProfile(body: { name: string; phone: string | null }) { return this.http.patch<ApiEnvelope<CustomerProfile>>('/api/v1/customers/me', body); }
  getAddresses() { return this.http.get<ApiEnvelope<CustomerAddress[]> & { meta: { page: number; pageSize: number; total: number } }>('/api/v1/customers/me/addresses'); }
  createAddress(body: Omit<CustomerAddress, 'id' | 'version' | 'createdAt' | 'updatedAt' | 'providerAddressCodes'>) {
    return this.http.post<ApiEnvelope<CustomerAddress>>('/api/v1/customers/me/addresses', body);
  }
  updateAddress(id: string, body: Partial<Pick<CustomerAddress, 'recipient' | 'phone' | 'addressText' | 'isDefault'>> & { version?: number }) {
    return this.http.patch<ApiEnvelope<CustomerAddress>>(`/api/v1/customers/me/addresses/${encodeURIComponent(id)}`, body);
  }
  deleteAddress(id: string) { return this.http.delete<ApiEnvelope<{ success: true }>>(`/api/v1/customers/me/addresses/${encodeURIComponent(id)}`); }

  customerConversation() { return this.http.get<ApiEnvelope<ChatConversation>>('/api/v1/chat/conversations/me'); }
  ownerInbox(page = 1, pageSize = 50) {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http.get<ApiEnvelope<ChatConversation[]> & { meta: { page: number; pageSize: number; total: number } }>('/api/v1/chat/conversations', { params });
  }
  history(id: string, cursor: { afterSequence?: number; beforeSequence?: number }, pageSize = 100) {
    let params = new HttpParams().set('pageSize', pageSize);
    if (cursor.afterSequence !== undefined) params = params.set('afterSequence', cursor.afterSequence);
    if (cursor.beforeSequence !== undefined) params = params.set('beforeSequence', cursor.beforeSequence);
    return this.http.get<ApiEnvelope<ChatMessage[]> & { meta: { afterSequence?: number; nextSequence?: number; beforeSequence?: number; previousSequence?: number; hasMore: boolean } }>(`/api/v1/chat/conversations/${encodeURIComponent(id)}/messages`, { params });
  }
  sendText(id: string, clientMessageId: string, body: string) {
    return this.http.post<ApiEnvelope<ChatMessage>>(`/api/v1/chat/conversations/${encodeURIComponent(id)}/messages`, { clientMessageId, body });
  }
  sendImages(id: string, clientMessageId: string, body: string, images: File[]) {
    const form = new FormData(); form.set('clientMessageId', clientMessageId);
    if (body) form.set('body', body);
    for (const image of images) form.append('images', image, image.name);
    return this.http.post<ApiEnvelope<ChatMessage>>(`/api/v1/chat/conversations/${encodeURIComponent(id)}/messages`, form);
  }
  markRead(id: string, sequence: number) {
    return this.http.post<ApiEnvelope<{ conversationId: string; lastReadSequence: number; unreadCount: number }>>(`/api/v1/chat/conversations/${encodeURIComponent(id)}/read`, { sequence });
  }
  setConversationStatus(id: string, status: 'OPEN' | 'CLOSED') {
    return this.http.patch<ApiEnvelope<ChatConversation>>(`/api/v1/chat/conversations/${encodeURIComponent(id)}/status`, { status });
  }
  loadPrivateImage(id: string) { return this.http.get(`/api/v1/chat/attachments/${encodeURIComponent(id)}`, { responseType: 'blob' }); }
}
