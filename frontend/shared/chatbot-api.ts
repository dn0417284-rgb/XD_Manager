import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

// Phạm vi trả lời của chatbot, suy ra từ vai trò người hỏi ở phía máy chủ.
export type ChatScope = 'CUSTOMER' | 'OPERATIONS' | 'ADMIN';
// Nguồn dữ liệu đã dùng để trả lời (grounding).
export type ChatSource = 'catalog-service' | 'sales-service' | 'inventory-service' | 'reporting-service' | 'product_demands' | 'knowledge-base';

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatReply {
  reply: string;
  scope: ChatScope;
  intent: string;
  provider: 'OPENAI' | 'GEMINI' | 'RULE';
  sources: ChatSource[];
  data?: unknown;
}

interface ApiEnvelope<T> { data: T }

@Injectable({ providedIn: 'root' })
export class ChatbotApi {
  private readonly http = inject(HttpClient);

  // Gửi câu hỏi tới trợ lý AI; máy chủ tự phân quyền theo vai trò từ token đính kèm.
  message(message: string, messages: ChatTurnInput[]) {
    return this.http.post<ApiEnvelope<ChatReply>>('/api/v1/chatbot/message', { message, messages });
  }
}
