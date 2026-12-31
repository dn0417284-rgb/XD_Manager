import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActorService } from '../../../core/services/actor.service';
import { apiErrorMessage, type PageMeta } from '../../../core/services/api.service';
import { UuidCellComponent } from '../../../shared/uuid-cell.component';
import {
  InventoryApiService,
  MOVEMENT_TYPES,
  type MovementType,
  type StockMovement,
} from '../inventory-api.service';


@Component({
  selector: 'app-movement-list',
  imports: [DatePipe, UuidCellComponent],
  templateUrl: './movement-list.component.html',
  styleUrl: './movement-list.component.css',
})
export class MovementListComponent implements OnDestroy {
  private readonly api = inject(InventoryApiService);
  private readonly actor = inject(ActorService);

  readonly isAdmin = this.actor.isAdmin;
  readonly notice = this.actor.adminBlockedMessage;

  readonly types = MOVEMENT_TYPES;

  readonly rows = signal<StockMovement[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly productFilter = signal('');
  readonly fromFilter = signal('');
  readonly toFilter = signal('');
  readonly typeFilter = signal<'' | MovementType>('');
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.load();
  }

  typeLabel(type: MovementType): string {
    switch (type) {
      case 'OPENING':
        return 'Tồn đầu kỳ';
      case 'RECEIPT':
        return 'Nhập kho';
      case 'RETURN':
        return 'Hoàn trả';
      case 'RESERVE':
        return 'Giữ hàng';
      case 'RELEASE':
        return 'Giải phóng';
      case 'CONSUME':
        return 'Xuất kho';
      case 'ADJUSTMENT':
        return 'Điều chỉnh';
    }
  }

  isPositive(value: string): boolean {
    return Number(value) > 0;
  }

  isNegative(value: string): boolean {
    return Number(value) < 0;
  }

  onProductInput(event: Event): void {
    this.productFilter.set(this.readValue(event));
    this.scheduleSearch();
  }


  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onFromInput(event: Event): void {
    this.fromFilter.set(this.readValue(event));
    this.applyFilter();
  }

  onToInput(event: Event): void {
    this.toFilter.set(this.readValue(event));
    this.applyFilter();
  }

  onTypeChange(event: Event): void {
    this.typeFilter.set(this.readValue(event) as '' | MovementType);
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
      .listMovements({
        page: this.page(),
        pageSize: this.pageSize,
        productId: this.productFilter().trim() || undefined,
        from: this.toIso(this.fromFilter(), false),
        to: this.toIso(this.toFilter(), true),
        movementType: this.typeFilter() || undefined,
      })
      .subscribe({
        next: (result) => {
          this.rows.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(apiErrorMessage(error, 'Không tải được lịch sử biến động kho.'));
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }


  private toIso(value: string, endOfDay: boolean): string | undefined {
    const date = value.trim();
    if (date.length === 0) {
      return undefined;
    }
    return `${date}T${endOfDay ? '23:59:59' : '00:00:00'}Z`;
  }

  private readValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
