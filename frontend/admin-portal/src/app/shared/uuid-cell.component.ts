import { Component, computed, input, signal } from '@angular/core';





@Component({
  selector: 'app-uuid-cell',
  templateUrl: './uuid-cell.component.html',
  styleUrl: './uuid-cell.component.css',
})
export class UuidCellComponent {
  readonly id = input.required<string>();

  private readonly copiedSignal = signal(false);
  readonly copied = this.copiedSignal.asReadonly();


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
    }
    document.body.removeChild(area);
  }
}
