import { afterRenderEffect, computed, effect, viewChild, Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthState, apiErrorMessage } from './auth-state';
import { ChatbotApi, ChatSource } from './chatbot-api';

const HISTORY_LIMIT = 50;

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatSource[];
  provider?: string;
}

// Nhãn hiển thị cho từng nguồn dữ liệu mà câu trả lời đã tra cứu (grounding).
const SOURCE_LABELS: Record<ChatSource, string> = {
  'catalog-service': 'Danh mục sản phẩm',
  'sales-service': 'Đơn hàng',
  'inventory-service': 'Tồn kho',
  'reporting-service': 'Báo cáo',
  'product_demands': 'Nhu cầu khách',
  'knowledge-base': 'Kiến thức vật liệu',
};

// Trợ lý AI dùng chung cho storefront và admin-portal: trả lời theo phạm vi vai trò của người hỏi.
@Component({
  selector: 'app-chatbot-widget',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chatbot-widget.component.html',
  styleUrl: './chatbot-widget.component.css',
})
export class ChatbotWidgetComponent {
  private readonly api = inject(ChatbotApi);
  private readonly auth = inject(AuthState);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly persistHistory = input(false);
  readonly open = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly turns = signal<ChatTurn[]>([]);
  draft = '';

  private readonly body = viewChild<ElementRef<HTMLElement>>('body');

  private readonly account = computed(() => this.auth.user()?.id || 'guest');
  private storageKey = '';
  private conversation = 0;

  constructor() {
    effect(() => {
      const account = this.account();
      this.storageKey = this.persistHistory() ? `xd_chat_history_${account}` : '';
      this.conversation++;
      this.turns.set(this.readHistory());
      this.busy.set(false);
      this.error.set('');
      this.draft = '';
      this.close();
    });
    afterRenderEffect(() => {
      const panel = this.body()?.nativeElement;
      if (panel && this.turns().length > 0) panel.scrollTop = panel.scrollHeight;
    });
  }

  private readHistory(): ChatTurn[] {
    if (!this.storageKey) return [];
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) ?? '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter(turn => (turn?.role === 'user' || turn?.role === 'assistant')
        && typeof turn.content === 'string' && turn.content.trim()
        && (turn.sources == null || (Array.isArray(turn.sources)
          && turn.sources.every((source: unknown) => typeof source === 'string' && Object.hasOwn(SOURCE_LABELS, source)))))
        .slice(-HISTORY_LIMIT);
    } catch {
      return [];
    }
  }

  private setHistory(turns: ChatTurn[]) {
    const recent = turns.slice(-HISTORY_LIMIT);
    this.turns.set(recent);
    if (!this.storageKey) return;
    try {
      if (recent.length) localStorage.setItem(this.storageKey, JSON.stringify(recent));
      else localStorage.removeItem(this.storageKey);
    } catch {
      // Storage can be disabled or full. Keep the current conversation in memory.
    }
  }

  clearHistory() {
    this.conversation++;
    this.setHistory([]);
    this.busy.set(false);
    this.error.set('');
    this.draft = '';
  }

  get subtitle() {
    if (this.auth.hasRole('OWNER', 'WAREHOUSE')) return 'Tra cứu kho & bán hàng';
    if (this.auth.hasRole('ADMIN')) return 'Hỗ trợ tài khoản & hệ thống';
    return 'Tư vấn vật liệu xây dựng';
  }

  // Gợi ý câu hỏi phù hợp phạm vi của từng vai trò.
  suggestions(): string[] {
    if (this.auth.hasRole('OWNER', 'WAREHOUSE')) return ['Tồn kho hiện tại thế nào?', 'Hàng nào sắp hết?', 'Top sản phẩm bán chạy', 'Gợi ý nhập hàng'];
    if (this.auth.hasRole('ADMIN')) return ['Tôi đổi mật khẩu ở đâu?', 'Hệ thống hỗ trợ những gì?'];
    return ['Xi măng nào còn hàng, giá bao nhiêu?', '1 m³ bê tông mác 250 cần bao nhiêu vật tư?', 'Sơn 50 m² tường cần bao nhiêu lít?', 'Mua cho công trình có chiết khấu và giao tận nơi không?'];
  }

  sourceLabel(source: ChatSource) {
    return SOURCE_LABELS[source] ?? source;
  }

  toggle() {
    const next = !this.open();
    this.open.set(next);
    this.error.set('');
  }

  close() { this.open.set(false); }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  useSuggestion(text: string) {
    this.draft = text;
    this.send();
  }

  send() {
    const message = this.draft.trim();
    if (!message || this.busy()) return;
    this.error.set('');
    this.draft = '';
    const conversation = this.conversation;
    const previous = this.turns();
    const history = previous.map(({ role, content }) => ({ role, content }));
    this.setHistory([...previous, { role: 'user', content: message }]);
    this.busy.set(true);
    this.api.message(message, history).subscribe({
      next: (response) => {
        if (conversation !== this.conversation) return;
        this.busy.set(false);
        const reply = response.data;
        this.setHistory([...this.turns(), { role: 'assistant', content: reply.reply, sources: reply.sources, provider: reply.provider }]);
      },
      error: (error: unknown) => {
        if (conversation !== this.conversation) return;
        this.busy.set(false);
        this.setHistory(previous);
        this.draft = message;
        this.error.set(apiErrorMessage(error, 'Trợ lý đang bận. Hãy thử lại sau.'));
      },
    });
  }

  greeting() {
    const user = this.auth.user();
    if (!user) return 'Xin chào! Tôi là trợ lý AI của XD Manager. Bạn cần tư vấn vật liệu xây dựng hay tra cứu thông tin gì?';
    if (this.auth.hasRole('OWNER', 'WAREHOUSE')) return `Xin chào ${user.displayName}! Tôi có thể tra cứu tồn kho, hàng sắp hết, sản phẩm bán chạy và gợi ý nhập hàng.`;
    if (this.auth.hasRole('ADMIN')) return `Xin chào ${user.displayName}! Tôi hỗ trợ tra cứu thông tin tài khoản và hệ thống kỹ thuật.`;
    return `Xin chào ${user.displayName}! Tôi tư vấn vật liệu, giá bán và tra cứu đơn hàng của bạn.`;
  }
}
