import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActorService } from '../../../core/services/actor.service';
import { apiErrorMessage, type PageMeta } from '../../../core/services/api.service';
import { UuidCellComponent } from '../../../shared/uuid-cell.component';
import {
  DAMAGED_RETURN_CONDITIONS,
  InventoryApiService,
  type DamagedReturn,
  type DamagedReturnCondition,
} from '../inventory-api.service';

@Component({
  selector: 'app-damaged-returns-list',
  imports: [DatePipe, UuidCellComponent],
  templateUrl: './damaged-returns-list.component.html',
  styleUrl: './damaged-returns-list.component.css',
})
export class DamagedReturnsListComponent implements OnDestroy {
  private readonly api = inject(InventoryApiService);
  private readonly actor = inject(ActorService);

  readonly isAdmin = this.actor.isAdmin;
  readonly notice = this.actor.adminBlockedMessage;
  readonly conditions = DAMAGED_RETURN_CONDITIONS;

  readonly rows = signal<DamagedReturn[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly productFilter = signal('');
  readonly conditionFilter = signal<'' | DamagedReturnCondition>('');
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.load();
  }

  conditionLabel(condition: DamagedReturnCondition): string {
    return condition === 'DAMAGED' ? 'Hư hỏng' : 'Lỗi thời';
  }

  shortId(value: string | null): string {
    return value ? value.slice(0, 8).toUpperCase() : '—';
  }

  onProductInput(event: Event): void {
    this.productFilter.set(this.readValue(event));
    this.scheduleSearch();
  }

  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onConditionChange(event: Event): void {
    this.conditionFilter.set(this.readValue(event) as '' | DamagedReturnCondition);
    this.applyFilter();
  }

  applyFilter(): void {
    this.page.set(1);
    this.load();
  }

  private scheduleSearch(immediate = false): void {
    if (this.searchTimer !== undefined) {
      clearTimeout(this.searchTimer);
    }
    if (immediate) {
      this.searchTimer = undefined;
      this.applyFilter();
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = undefined;
      this.applyFilter();
    }, 300);
  }

  ngOnDestroy(): void {
    if (this.searchTimer !== undefined) {
      clearTimeout(this.searchTimer);
    }
  }

  goToPage(page: number): void {
    if (page < 1) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listDamagedReturns({
        page: this.page(),
        pageSize: this.pageSize,
        productId: this.productFilter().trim() || undefined,
        condition: this.conditionFilter() || undefined,
      })
      .subscribe({
        next: (result) => {
          this.rows.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(apiErrorMessage(error, 'Không tải được danh sách hàng hoàn hỏng/lỗi thời.'));
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }

  private readValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
