import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActorService } from '../../../core/services/actor.service';
import { apiErrorMessage, type PageMeta } from '../../../core/services/api.service';
import { UuidCellComponent } from '../../../shared/uuid-cell.component';
import { InventoryApiService, type StockBalance } from '../inventory-api.service';

interface OpeningRow {
  productId: string;
  quantity: string;
  minStock: string;
}

interface BalanceStats {
  total: number;
  reserved: number;
  lowStock: number;
}

const EMPTY_OPENING: OpeningRow = { productId: '', quantity: '', minStock: '' };

/** Bảng theo dõi tồn kho: on_hand, reserved, available, ngưỡng min_stock, nhập tồn đầu kỳ. */
@Component({
  selector: 'app-balance-list',
  imports: [UuidCellComponent],
  template: `
    <div class="page-head">
      <div>
        <h1>Tồn kho</h1>
        <p class="subtitle">Theo dõi tồn thực tế, hàng đang giữ, tồn khả dụng và ngưỡng cảnh báo tồn thấp.</p>
      </div>
    </div>

    @if (isAdmin()) {
      <p class="notice" role="alert">{{ notice }}</p>
    }

    <div class="stats">
      <div class="stat">
        <span class="stat-label">Tổng mặt hàng đang quản lý</span>
        <span class="stat-value">{{ stats().total }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Mặt hàng đang giữ chờ xuất</span>
        <span class="stat-value">{{ stats().reserved }}</span>
      </div>
      <div class="stat" [class.stat-warn]="stats().lowStock > 0">
        <span class="stat-label">Cảnh báo tồn kho thấp</span>
        <span class="stat-value">{{ stats().lowStock }}</span>
      </div>
    </div>

    <div class="filters">
      <input
        type="text"
        placeholder="Tìm theo mã sản phẩm..."
        [value]="productFilter()"
        (input)="onProductInput($event)"
        (keydown.enter)="onSearchNow()"
        aria-label="Tìm theo mã sản phẩm"
      />
      <label class="checkbox">
        <input type="checkbox" [checked]="lowStockOnly()" (change)="onLowStockToggle($event)" />
        Chỉ hiện tồn thấp
      </label>
      @if (canOperate()) {
        <button type="button" class="push-right" (click)="openOpening()">
          <span aria-hidden="true">＋</span> Nhập tồn đầu kỳ
        </button>
      }
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }

    @if (loading()) {
      <p class="muted">Đang tải tồn kho…</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Mã sản phẩm</th>
              <th scope="col" class="num">Tồn thực tế</th>
              <th scope="col" class="num">Đang giữ</th>
              <th scope="col" class="num">Tồn khả dụng</th>
              <th scope="col" class="num">Ngưỡng tối thiểu</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (balance of rows(); track balance.productId) {
              <tr [class.low]="balance.lowStock">
                <td><app-uuid-cell [id]="balance.productId" /></td>
                <td class="num">{{ balance.onHand }}</td>
                <td class="num">{{ balance.reserved }}</td>
                <td class="num">
                  <span class="available">{{ balance.available }}</span>
                </td>
                <td class="num">{{ balance.minStock }}</td>
                <td>
                  @if (balance.lowStock) {
                    <span class="badge badge-danger">Tồn thấp</span>
                  } @else {
                    <span class="badge badge-ok">Đủ hàng</span>
                  }
                </td>
                <td>
                  <div class="btn-group">
                    @if (canOperate()) {
                      <button type="button" class="secondary btn-sm" (click)="openMinStock(balance)">Cấu hình ngưỡng</button>
                    } @else {
                      <span class="muted">Chỉ xem</span>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="empty">Chưa có dữ liệu tồn kho.</td>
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

    @if (minStockOpen()) {
      <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Cấu hình ngưỡng tồn tối thiểu</h2>
            <button type="button" class="modal-close" (click)="closeMinStock()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          <p class="muted">Sản phẩm {{ minStockTarget()?.productId }}</p>
          @if (minStockError()) {
            <p class="error" role="alert">{{ minStockError() }}</p>
          }
          <label class="field">
            Ngưỡng tối thiểu
            <input type="number" min="0" step="0.001" [value]="minStockValue()" (input)="onMinStockInput($event)" />
          </label>
          <div class="actions">
            <button type="button" (click)="saveMinStock()" [disabled]="busy()">
              {{ busy() ? 'Đang lưu…' : 'Lưu ngưỡng' }}
            </button>
            <button type="button" class="secondary" (click)="closeMinStock()" [disabled]="busy()">Hủy</button>
          </div>
        </div>
      </div>
    }

    @if (openingOpen()) {
      <div class="modal-backdrop">
        <div class="modal wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Nhập tồn đầu kỳ (OPENING)</h2>
            <button type="button" class="modal-close" (click)="closeOpening()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          <p class="muted">Ghi biến động OPENING và cộng tồn thực tế cho các sản phẩm liệu kê.</p>
          @if (openingError()) {
            <p class="error" role="alert">{{ openingError() }}</p>
          }
          @if (openingResult(); as result) {
            <p class="success" role="status">
              Đã ghi tồn đầu kỳ (operation {{ result.operationId }}), {{ result.applied ? 'áp dụng mới' : 'trùng nội dung — bỏ qua' }}.
            </p>
          }
          <label class="field">
            Ghi chú
            <input [value]="openingNote()" (input)="onOpeningNote($event)" />
          </label>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Mã sản phẩm (UUID)</th>
                  <th scope="col" class="num">Số lượng</th>
                  <th scope="col" class="num">Ngưỡng tối thiểu (tùy chọn)</th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                @for (row of openingRows(); track $index) {
                  <tr>
                    <td><input [value]="row.productId" (input)="patchOpeningRow($index, 'productId', $event)" /></td>
                    <td class="num"><input type="number" min="0.001" step="0.001" [value]="row.quantity" (input)="patchOpeningRow($index, 'quantity', $event)" /></td>
                    <td class="num"><input type="number" min="0" step="0.001" [value]="row.minStock" (input)="patchOpeningRow($index, 'minStock', $event)" /></td>
                    <td><div class="btn-group"><button type="button" class="danger btn-sm" (click)="removeOpeningRow($index)">✕</button></div></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="empty">Chưa có dòng tồn đầu kỳ.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <button type="button" class="secondary btn-sm" (click)="addOpeningRow()" [disabled]="busy()">
            ＋ Thêm dòng
          </button>
          <div class="actions">
            <button type="button" (click)="saveOpening()" [disabled]="busy()">
              {{ busy() ? 'Đang gửi…' : 'Ghi tồn đầu kỳ' }}
            </button>
            <button type="button" class="secondary" (click)="closeOpening()" [disabled]="busy()">Đóng</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class BalanceListComponent implements OnDestroy {
  private readonly api = inject(InventoryApiService);
  private readonly actor = inject(ActorService);

  readonly isAdmin = this.actor.isAdmin;
  readonly canOperate = this.actor.canOperate;
  readonly notice = this.actor.adminBlockedMessage;

  readonly stats = signal<BalanceStats>({ total: 0, reserved: 0, lowStock: 0 });

  readonly rows = signal<StockBalance[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);

  readonly productFilter = signal('');
  readonly lowStockOnly = signal(false);
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly minStockOpen = signal(false);
  readonly minStockTarget = signal<StockBalance | null>(null);
  readonly minStockValue = signal('');
  readonly minStockError = signal('');

  readonly openingOpen = signal(false);
  readonly openingRows = signal<OpeningRow[]>([{ ...EMPTY_OPENING }]);
  readonly openingNote = signal('');
  readonly openingError = signal('');
  readonly openingResult = signal<{ operationId: string; applied: boolean; duplicate: boolean } | null>(null);

  constructor() {
    this.load();
    this.loadStats();
  }

  onProductInput(event: Event): void {
    this.productFilter.set((event.target as HTMLInputElement).value);
    this.scheduleSearch();
  }

  /** Nhấn Enter trong ô tìm kiếm: tìm ngay, không chờ debounce. */
  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onLowStockToggle(event: Event): void {
    this.lowStockOnly.set((event.target as HTMLInputElement).checked);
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
      .listBalances({
        page: this.page(),
        pageSize: this.pageSize,
        productId: this.productFilter().trim() || undefined,
        lowStock: this.lowStockOnly() ? true : undefined,
      })
      .subscribe({
        next: (result) => {
          this.rows.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(apiErrorMessage(error, 'Không tải được dữ liệu tồn kho.'));
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }

  /** Tổng hợp nhanh 3 chỉ số toàn kho (không phụ thuộc bộ lọc đang xem). */
  private loadStats(): void {
    this.api.listBalances({ pageSize: 100 }).subscribe({
      next: (result) => {
        this.stats.set({
          total: result.meta.total,
          reserved: result.data.filter((balance) => Number(balance.reserved) > 0).length,
          lowStock: result.data.filter((balance) => balance.lowStock).length,
        });
      },
      error: () => this.stats.set({ total: 0, reserved: 0, lowStock: 0 }),
    });
  }

  openMinStock(balance: StockBalance): void {
    this.minStockTarget.set(balance);
    this.minStockValue.set(balance.minStock);
    this.minStockError.set('');
    this.minStockOpen.set(true);
  }

  onMinStockInput(event: Event): void {
    this.minStockValue.set((event.target as HTMLInputElement).value);
  }

  closeMinStock(): void {
    if (this.busy()) {
      return;
    }
    this.minStockOpen.set(false);
    this.minStockTarget.set(null);
  }

  saveMinStock(): void {
    const target = this.minStockTarget();
    if (!target || this.busy()) {
      return;
    }
    const minStock = this.minStockValue().trim();
    if (minStock.length === 0) {
      this.minStockError.set('Vui lòng nhập ngưỡng tồn tối thiểu.');
      return;
    }
    this.busy.set(true);
    this.minStockError.set('');
    this.api.setMinStock(target.productId, minStock, target.version).subscribe({
      next: () => {
        this.busy.set(false);
        this.minStockOpen.set(false);
        this.minStockTarget.set(null);
        this.load();
        this.loadStats();
      },
      error: (error) => {
        this.minStockError.set(apiErrorMessage(error, 'Không lưu được ngưỡng tồn tối thiểu.'));
        this.busy.set(false);
      },
    });
  }

  openOpening(): void {
    this.openingRows.set([{ ...EMPTY_OPENING }]);
    this.openingNote.set('');
    this.openingError.set('');
    this.openingResult.set(null);
    this.openingOpen.set(true);
  }

  closeOpening(): void {
    if (this.busy()) {
      return;
    }
    this.openingOpen.set(false);
  }

  onOpeningNote(event: Event): void {
    this.openingNote.set((event.target as HTMLInputElement).value);
  }

  addOpeningRow(): void {
    this.openingRows.update((rows) => [...rows, { ...EMPTY_OPENING }]);
  }

  removeOpeningRow(index: number): void {
    this.openingRows.update((rows) => rows.filter((_, i) => i !== index));
  }

  patchOpeningRow(index: number, key: keyof OpeningRow, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.openingRows.update((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }

  saveOpening(): void {
    if (this.busy()) {
      return;
    }
    const lines = this.openingRows()
      .filter((row) => row.productId.trim().length > 0 && row.quantity.trim().length > 0)
      .map((row) => ({
        productId: row.productId.trim(),
        quantity: row.quantity.trim(),
        ...(row.minStock.trim() ? { minStock: row.minStock.trim() } : {}),
      }));
    if (lines.length === 0) {
      this.openingError.set('Vui lòng nhập ít nhất một dòng có mã sản phẩm và số lượng.');
      return;
    }
    this.busy.set(true);
    this.openingError.set('');
    this.openingResult.set(null);
    this.api
      .createOpening({ note: this.openingNote().trim() || undefined, lines })
      .subscribe({
        next: (result) => {
          this.openingResult.set(result);
          this.busy.set(false);
          this.openingRows.set([{ ...EMPTY_OPENING }]);
          this.openingNote.set('');
          this.load();
          this.loadStats();
        },
        error: (error) => {
          this.openingError.set(apiErrorMessage(error, 'Không ghi được tồn đầu kỳ.'));
          this.busy.set(false);
        },
      });
  }
}
