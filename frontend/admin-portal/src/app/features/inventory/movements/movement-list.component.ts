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

/** Lịch sử biến động kho: bảng sổ cái stock_movements lọc theo sản phẩm và khoảng thời gian. */
@Component({
  selector: 'app-movement-list',
  imports: [DatePipe, UuidCellComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Lịch sử biến động kho</h1>
        <p class="subtitle">Sổ cái stock_movements: mọi thay đổi tồn thực tế và hàng đang giữ theo thời gian.</p>
      </div>
    </div>

    @if (isAdmin()) {
      <p class="notice" role="alert">{{ notice }}</p>
    }

    <div class="filters filters-end">
      <input
        type="text"
        placeholder="Tìm theo mã sản phẩm, ghi chú..."
        [value]="productFilter()"
        (input)="onProductInput($event)"
        (keydown.enter)="onSearchNow()"
        aria-label="Tìm theo mã sản phẩm hoặc ghi chú"
      />
      <label class="field field-inline">
        Từ ngày
        <input type="date" [value]="fromFilter()" (change)="onFromInput($event)" aria-label="Từ ngày" />
      </label>
      <label class="field field-inline">
        Đến ngày
        <input type="date" [value]="toFilter()" (change)="onToInput($event)" aria-label="Đến ngày" />
      </label>
      <select [value]="typeFilter()" (change)="onTypeChange($event)" aria-label="Lọc theo loại biến động">
        <option value="">Tất cả loại</option>
        @for (type of types; track type) {
          <option [value]="type">{{ typeLabel(type) }}</option>
        }
      </select>
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }

    @if (loading()) {
      <p class="muted">Đang tải lịch sử biến động…</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Thời gian</th>
              <th scope="col">Mã sản phẩm</th>
              <th scope="col">Loại</th>
              <th scope="col" class="num">Δ Tồn thực tế</th>
              <th scope="col" class="num">Δ Đang giữ</th>
              <th scope="col">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            @for (movement of rows(); track movement.id) {
              <tr>
                <td>{{ movement.occurredAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td><app-uuid-cell [id]="movement.productId" /></td>
                <td>
                  <span
                    class="badge"
                    [class.badge-ok]="movement.movementType === 'RECEIPT' || movement.movementType === 'RETURN'"
                    [class.badge-info]="movement.movementType === 'OPENING' || movement.movementType === 'RELEASE'"
                    [class.badge-warn]="movement.movementType === 'RESERVE' || movement.movementType === 'ADJUSTMENT'"
                    [class.badge-danger]="movement.movementType === 'CONSUME'"
                  >
                    {{ typeLabel(movement.movementType) }}
                  </span>
                </td>
                <td
                  class="num"
                  [class.diff-pos]="isPositive(movement.onHandDelta)"
                  [class.diff-neg]="isNegative(movement.onHandDelta)"
                >
                  {{ movement.onHandDelta }}
                </td>
                <td
                  class="num"
                  [class.diff-pos]="isPositive(movement.reservedDelta)"
                  [class.diff-neg]="isNegative(movement.reservedDelta)"
                >
                  {{ movement.reservedDelta }}
                </td>
                <td>{{ movement.note || '—' }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="empty">Chưa có biến động kho phù hợp.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (meta(); as pageMeta) {
        <div class="pagination">
          <button
            type="button"
            class="secondary btn-sm"
            (click)="goToPage(pageMeta.page - 1)"
            [disabled]="pageMeta.page <= 1 || loading()"
          >
            ‹ Trang trước
          </button>
          <span>Trang {{ pageMeta.page }} · {{ pageMeta.total }} bản ghi</span>
          <button
            type="button"
            class="secondary btn-sm"
            (click)="goToPage(pageMeta.page + 1)"
            [disabled]="pageMeta.page * pageMeta.pageSize >= pageMeta.total || loading()"
          >
            Trang sau ›
          </button>
        </div>
      }
    }
  `,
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

  /** Nhấn Enter trong ô tìm kiếm: tìm ngay, không chờ debounce. */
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

  /** Đặt lại về trang 1 rồi tải lại danh sách theo bộ lọc hiện tại. */
  applyFilter(): void {
    this.page.set(1);
    this.load();
  }

  /** Tìm kiếm tự động: debounce 300ms để không gọi API liên tục khi đang gõ. */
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

  /** Chuyển ngày (YYYY-MM-DD) thành ISO 8601 UTC; `endOfDay` bao trọn ngày đến. */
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
