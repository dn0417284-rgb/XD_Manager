import { afterRenderEffect, computed, effect, viewChild, Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthState, apiErrorMessage } from './auth-state';
import { ChatbotApi, ChatSource } from './chatbot-api';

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

  readonly open = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly turns = signal<ChatTurn[]>([]);
  draft = '';

  private readonly body = viewChild<ElementRef<HTMLElement>>('body');

  private readonly account = computed(() => this.auth.user()?.id);
  private conversation = 0;

  constructor() {
    effect(() => {
      this.account();
      this.conversation++;
      this.turns.set([]);
      this.busy.set(false);
      this.error.set('');
      this.draft = '';
      this.close();
    });
    afterRenderEffect(() => {
      const panel = this.body()?.nativeElement;
      if (panel && this.turns().length > 1) panel.scrollTop = panel.scrollHeight;
    });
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
    if (next && this.turns().length === 0) this.turns.set([{ role: 'assistant', content: this.greeting() }]);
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
    const history = this.turns().slice(1).map((turn) => ({ role: turn.role, content: turn.content }));
    this.turns.update((list) => [...list, { role: 'user', content: message }]);
    this.busy.set(true);
    this.api.message(message, history).subscribe({
      next: (response) => {
        if (conversation !== this.conversation) return;
        this.busy.set(false);
        const reply = response.data;
        this.turns.update((list) => [...list, { role: 'assistant', content: reply.reply, sources: reply.sources, provider: reply.provider }]);
      },
      error: (error: unknown) => {
        if (conversation !== this.conversation) return;
        this.busy.set(false);
        this.turns.update(list => list.slice(0, -1));
        this.draft = message;
        this.error.set(apiErrorMessage(error, 'Trợ lý đang bận. Hãy thử lại sau.'));
      },
    });
  }

  private greeting() {
    const user = this.auth.user();
    if (!user) return 'Xin chào! Tôi là trợ lý AI của XD Manager. Bạn cần tư vấn vật liệu xây dựng hay tra cứu thông tin gì?';
    if (this.auth.hasRole('OWNER', 'WAREHOUSE')) return `Xin chào ${user.displayName}! Tôi có thể tra cứu tồn kho, hàng sắp hết, sản phẩm bán chạy và gợi ý nhập hàng.`;
    if (this.auth.hasRole('ADMIN')) return `Xin chào ${user.displayName}! Tôi hỗ trợ tra cứu thông tin tài khoản và hệ thống kỹ thuật.`;
    return `Xin chào ${user.displayName}! Tôi tư vấn vật liệu, giá bán và tra cứu đơn hàng của bạn.`;
  }
}
