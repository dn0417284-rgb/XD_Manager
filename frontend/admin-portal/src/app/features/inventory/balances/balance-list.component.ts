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


@Component({
  selector: 'app-balance-list',
  imports: [UuidCellComponent],
  templateUrl: './balance-list.component.html',
  styleUrl: './balance-list.component.css',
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


  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onLowStockToggle(event: Event): void {
    this.lowStockOnly.set((event.target as HTMLInputElement).checked);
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
