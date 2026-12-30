import type { ChatScope } from "../../auth/chatbot-actor";

// Câu hỏi gửi tới chatbot.
export interface ChatMessageInput {
  message: string;
  messages?: ChatMessage[];
  history?: ChatMessage[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// Loại ý định được nhận diện theo quy tắc (rule-based) trước khi truy vấn dữ liệu.
export type ChatIntent =
  | "GREETING"
  | "PRODUCT_PRICE"
  | "PRODUCT_INFO"
  | "MATERIAL_NORM"
  | "MY_ORDERS"
  | "STOCK"
  | "LOW_STOCK"
  | "TOP_SELLING"
  | "RESTOCK"
  | "REVENUE"
  | "ACCOUNT"
  | "SYSTEM"
  | "REFUSE"
  | "OUT_OF_SCOPE"
  | "FALLBACK";

// Nguồn dữ liệu đã dùng để trả lời (grounding), hiển thị cho người dùng biết câu trả lời có căn cứ.
export type ChatSource =
  | "catalog-service"
  | "sales-service"
  | "inventory-service"
  | "reporting-service"
  | "product_demands"
  | "knowledge-base";

export interface ChatReply {
  reply: string;
  scope: ChatScope;
  intent: ChatIntent;
  provider: "OPENAI" | "GEMINI" | "RULE";
  sources: ChatSource[];
  data?: unknown;
}

export interface ProductLite {
  id: string;
  name: string;
  unit: string;
  price: number | null;
  available: number | null;
  brand: string | null;
  specification: string | null;
  category: string | null;
}

export interface OrderLite {
  id: string;
  status: string;
  total: number;
  createdAt: string;
  itemCount?: number;
}

export interface BalanceLite {
  productId: string;
  name: string;
  onHand: number;
  available: number;
  minStock: number;
  lowStock: boolean;
}
