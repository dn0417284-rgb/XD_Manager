import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { Page } from '../app.routes';
import { ResourceApiService, type ResourceRow } from '../core/services/resource-api.service';

@Component({
  imports: [CurrencyPipe],
  templateUrl: './resource.component.html',
  styleUrl: './resource.component.css',
})
export class ResourceComponent {
  readonly page = inject(ActivatedRoute).snapshot.data['page'] as Page;
  readonly rows = signal<ResourceRow[] | null>(null);
  readonly error = signal('');
  readonly loading = signal(true);
  private readonly api = inject(ResourceApiService);

  constructor() { this.load(); }

  load() {
    this.loading.set(true); this.error.set('');
    this.api.list(this.page.endpoint).subscribe({
      next: rows => { this.rows.set(rows); this.loading.set(false); },
      error: () => { this.loading.set(false); this.error.set('Không tải được dữ liệu từ API Gateway.'); },
    });
  }
}
