import { Component, computed, input, signal } from '@angular/core';

/**
 * Hiển thị mã định danh (thường là UUID 36 ký tự) dạng rút gọn cho gọn bảng,
 * kèm tooltip mã đầy đủ và nút sao chép toàn bộ giá trị.
 */
@Component({
  selector: 'app-uuid-cell',
  template: `
    <span class="uuid">
      <span class="uuid-code" [title]="id()">{{ display() }}</span>
      <button
        type="button"
        class="copy-btn"
        (click)="copy()"
        [attr.title]="copied() ? 'Đã sao chép' : 'Sao chép mã đầy đủ'"
        aria-label="Sao chép mã đầy đủ"
      >
        {{ copied() ? '✓' : '⧉' }}
      </button>
    </span>
  `,
})
export class UuidCellComponent {
  readonly id = input.required<string>();

  private readonly copiedSignal = signal(false);
  readonly copied = this.copiedSignal.asReadonly();

  /** Rút gọn 8 ký tự đầu cho mã dài, giữ nguyên mã ngắn (ví dụ XM-HT40). */
  readonly display = computed(() => {
    const value = this.id();
    return value.length > 12 ? `${value.slice(0, 8)}…` : value;
  });

  copy(): void {
    const value = this.id();
    const done = () => {
      this.copiedSignal.set(true);
      window.setTimeout(() => this.copiedSignal.set(false), 1500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).then(done, () => this.copyFallback(value, done));
    } else {
      this.copyFallback(value, done);
    }
  }

  /** Phương án dự phòng khi Clipboard API không khả dụng (ngữ cảnh không bảo mật). */
  private copyFallback(text: string, done: () => void): void {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      done();
    } catch {
      /* bỏ qua khi trình duyệt chặn sao chép */
    }
    document.body.removeChild(area);
  }
}
