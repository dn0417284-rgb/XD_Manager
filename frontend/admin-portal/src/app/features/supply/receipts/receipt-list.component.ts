import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { ActorService } from '../../../core/services/actor.service';
import { apiErrorMessage, type PageMeta } from '../../../core/services/api.service';
import {
  SupplyApiService,
  RECEIPT_STATUSES,
  type ConfirmReceiptItem,
  type Receipt,
  type ReceiptItem,
  type ReceiptItemInput,
  type ReceiptStatus,
  type Supplier,
} from '../supply-api.service';

interface ReceiptItemForm {
  productId: string;
  productName: string;
  unitName: string;
  plannedQty: string;
  acceptedQty: string;
  unitCost: string;
  note: string;
}

interface ReceiptFormState {
  supplierId: string;
  code: string;
  note: string;
  items: ReceiptItemForm[];
}

interface ConfirmRow {
  itemId: string;
  productName: string;
  plannedQty: string;
  acceptedQty: string;
}

const EMPTY_ITEM: ReceiptItemForm = {
  productId: '',
  productName: '',
  unitName: '',
  plannedQty: '',
  acceptedQty: '',
  unitCost: '',
  note: '',
};

/** Quản lý Phiếu nhập: lập/sửa phiếu nháp, xác nhận nhập kho (có hộp thoại), hủy phiếu nháp. */
@Component({
  selector: 'app-receipt-list',
  imports: [CurrencyPipe, DatePipe],
  template: `
    <div class="page-head">
      <div>
        <h1>Phiếu nhập hàng</h1>
        <p class="subtitle">Lập phiếu nhập nháp, xác nhận nhập kho và theo dõi trạng thái từng phiếu.</p>
      </div>
    </div>

    @if (isAdmin()) {
      <p class="notice" role="alert">{{ notice }}</p>
    }

    <div class="filters">
      <input
        type="text"
        placeholder="Tìm theo mã phiếu, nhà cung cấp..."
        [value]="q()"
        (input)="onSearchInput($event)"
        (keydown.enter)="onSearchNow()"
        aria-label="Tìm theo mã phiếu hoặc nhà cung cấp"
      />
      <select [value]="statusFilter()" (change)="onStatusChange($event)" aria-label="Lọc theo trạng thái">
        <option value="">Tất cả trạng thái</option>
        @for (status of statuses; track status) {
          <option [value]="status">{{ statusLabel(status) }}</option>
        }
      </select>
      @if (canOperate()) {
        <button type="button" class="push-right" (click)="openCreate()" [disabled]="loading()">
          <span aria-hidden="true">＋</span> Lập phiếu nhập
        </button>
      }
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }

    @if (loading()) {
      <p class="muted">Đang tải phiếu nhập…</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Mã phiếu</th>
              <th scope="col">Nhà cung cấp</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">Ngày tạo</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (receipt of rows(); track receipt.id) {
              <tr>
                <td><span class="code">{{ receipt.code }}</span></td>
                <td>{{ receipt.supplierName }}</td>
                <td>
                  <span
                    class="badge"
                    [class.badge-warn]="receipt.status === 'DRAFT'"
                    [class.badge-info]="receipt.status === 'CONFIRMING'"
                    [class.badge-ok]="receipt.status === 'CONFIRMED'"
                    [class.badge-danger]="receipt.status === 'CANCELLED'"
                  >
                    {{ statusLabel(receipt.status) }}
                  </span>
                </td>
                <td>{{ receipt.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>
                  <div class="btn-group">
                    @if (receipt.status === 'DRAFT' && canOperate()) {
                      <button type="button" class="secondary btn-sm" (click)="openEdit(receipt)" [disabled]="busy()">Sửa</button>
                      <button type="button" class="btn-sm" (click)="openConfirm(receipt)" [disabled]="busy()">
                        Xác nhận nhập kho
                      </button>
                      <button type="button" class="danger btn-sm" (click)="cancelReceipt(receipt)" [disabled]="busy()">
                        Hủy phiếu
                      </button>
                    } @else {
                      <button type="button" class="secondary btn-sm" (click)="openDetail(receipt)" [disabled]="busy()">
                        Xem chi tiết
                      </button>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="empty">Chưa có phiếu nhập phù hợp.</td>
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

    @if (formOpen()) {
      <div class="modal-backdrop">
        <div class="modal xl" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>{{ editing() ? 'Sửa phiếu nhập nháp' : 'Lập phiếu nhập nháp' }}</h2>
            <button type="button" class="modal-close" (click)="closeForm()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          @if (formError()) {
            <p class="error" role="alert">{{ formError() }}</p>
          }
          <div class="form-grid">
            <label class="field span-2">
              Nhà cung cấp
              <select
                [value]="form().supplierId"
                [disabled]="editing() !== null || formLoading()"
                (change)="patchForm('supplierId', $event)"
              >
                <option value="">— Chọn nhà cung cấp —</option>
                @for (supplier of suppliers(); track supplier.id) {
                  <option [value]="supplier.id">{{ supplier.code }} · {{ supplier.name }}</option>
                }
              </select>
            </label>
            <label class="field">
              Mã phiếu (bỏ trống để hệ thống sinh)
              <input [value]="form().code" [disabled]="editing() !== null" (input)="patchForm('code', $event)" />
            </label>
            <label class="field">
              Ghi chú
              <input [value]="form().note" (input)="patchForm('note', $event)" />
            </label>
          </div>

          <datalist id="product-options">
            @for (code of itemProductOptions(); track code) {
              <option [value]="code"></option>
            }
          </datalist>

          <div class="section-head">
            <h3>Dòng hàng</h3>
            <button type="button" class="secondary btn-sm" (click)="addItem()" [disabled]="busy()">
              ＋ Thêm dòng hàng
            </button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Mã sản phẩm</th>
                  <th scope="col">Tên sản phẩm</th>
                  <th scope="col">Đơn vị</th>
                  <th scope="col" class="num">SL dự kiến</th>
                  <th scope="col" class="num">SL thực nhận</th>
                  <th scope="col" class="num">Đơn giá</th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                @for (item of form().items; track $index) {
                  <tr>
                    <td><input list="product-options" [value]="item.productId" (input)="patchItem($index, 'productId', $event)" aria-label="Mã sản phẩm" /></td>
                    <td><input [value]="item.productName" (input)="patchItem($index, 'productName', $event)" /></td>
                    <td><input [value]="item.unitName" (input)="patchItem($index, 'unitName', $event)" /></td>
                    <td class="num"><input type="number" min="0" step="0.001" [value]="item.plannedQty" (input)="patchItem($index, 'plannedQty', $event)" /></td>
                    <td class="num"><input type="number" min="0" step="0.001" [value]="item.acceptedQty" (input)="patchItem($index, 'acceptedQty', $event)" /></td>
                    <td class="num"><input type="number" min="0" step="1" [value]="item.unitCost" (input)="patchItem($index, 'unitCost', $event)" /></td>
                    <td><div class="btn-group"><button type="button" class="danger btn-sm" (click)="removeItem($index)">✕</button></div></td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="empty">Chưa có dòng hàng.</td></tr>
                }
              </tbody>
            </table>
          </div>

          <div class="actions">
            <button type="button" (click)="save()" [disabled]="busy()">
              {{ busy() ? 'Đang lưu…' : 'Lưu phiếu nháp' }}
            </button>
            <button type="button" class="secondary" (click)="closeForm()" [disabled]="busy()">Hủy</button>
          </div>
        </div>
      </div>
    }

    @if (confirmOpen()) {
      <div class="modal-backdrop">
        <div class="modal wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Xác nhận nhập kho</h2>
            <button type="button" class="modal-close" (click)="closeConfirm()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          <p class="muted">
            Phiếu <strong>{{ confirmTarget()?.code }}</strong> · Nhà cung cấp
            {{ confirmTarget()?.supplierName }}. Kiểm tra số thực nhận trước khi xác nhận; tồn kho sẽ được cộng ngay.
          </p>
          @if (confirmError()) {
            <p class="error" role="alert">{{ confirmError() }}</p>
          }
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Sản phẩm</th>
                  <th scope="col" class="num">SL dự kiến</th>
                  <th scope="col" class="num">SL thực nhận</th>
                </tr>
              </thead>
              <tbody>
                @for (row of confirmRows(); track row.itemId) {
                  <tr>
                    <td>{{ row.productName }}</td>
                    <td class="num">{{ row.plannedQty }}</td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        [value]="row.acceptedQty"
                        (input)="patchConfirmRow($index, $event)"
                      />
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="3" class="empty">Phiếu không có dòng hàng.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <div class="actions">
            <button type="button" (click)="confirmReceipt()" [disabled]="busy()">
              {{ busy() ? 'Đang xác nhận…' : 'Xác nhận nhập kho' }}
            </button>
            <button type="button" class="secondary" (click)="closeConfirm()" [disabled]="busy()">Đóng</button>
          </div>
        </div>
      </div>
    }

    @if (detailOpen()) {
      <div class="modal-backdrop">
        <div class="modal xl" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Chi tiết phiếu {{ detailTarget()?.code }}</h2>
            <button type="button" class="modal-close" (click)="closeDetail()" aria-label="Đóng">✕</button>
          </div>
          @if (detailError()) {
            <p class="error" role="alert">{{ detailError() }}</p>
          }
          @if (detailTarget(); as receipt) {
            <div class="detail-meta">
              <span><strong>Nhà cung cấp:</strong> {{ receipt.supplierName }}</span>
              <span>
                <strong>Trạng thái:</strong>
                <span
                  class="badge"
                  [class.badge-warn]="receipt.status === 'DRAFT'"
                  [class.badge-info]="receipt.status === 'CONFIRMING'"
                  [class.badge-ok]="receipt.status === 'CONFIRMED'"
                  [class.badge-danger]="receipt.status === 'CANCELLED'"
                >{{ statusLabel(receipt.status) }}</span>
              </span>
              <span><strong>Ngày tạo:</strong> {{ receipt.createdAt | date: 'dd/MM/yyyy HH:mm' }}</span>
              @if (receipt.confirmedAt) {
                <span><strong>Ngày xác nhận:</strong> {{ receipt.confirmedAt | date: 'dd/MM/yyyy HH:mm' }}</span>
              }
              @if (receipt.note) {
                <span class="span-2"><strong>Ghi chú:</strong> {{ receipt.note }}</span>
              }
            </div>
          }
          @if (detailLoading()) {
            <p class="muted">Đang tải chi tiết phiếu…</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Mã sản phẩm</th>
                    <th scope="col">Tên sản phẩm</th>
                    <th scope="col">Đơn vị</th>
                    <th scope="col" class="num">SL dự kiến</th>
                    <th scope="col" class="num">SL thực nhận</th>
                    <th scope="col" class="num">Đơn giá</th>
                    <th scope="col" class="num">Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of detailItems(); track item.id) {
                    <tr>
                      <td><span class="code">{{ item.productId }}</span></td>
                      <td>{{ item.productName }}</td>
                      <td>{{ item.unitName }}</td>
                      <td class="num">{{ item.plannedQty }}</td>
                      <td class="num">{{ item.acceptedQty }}</td>
                      <td class="num">{{ item.unitCost | currency: 'VND' }}</td>
                      <td class="num">{{ item.lineTotal | currency: 'VND' }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="7" class="empty">Phiếu không có dòng hàng.</td></tr>
                  }
                </tbody>
                @if (detailItems().length) {
                  <tfoot>
                    <tr>
                      <td colspan="6" class="num"><strong>Tổng tiền</strong></td>
                      <td class="num"><strong>{{ detailTotal() | currency: 'VND' }}</strong></td>
                    </tr>
                  </tfoot>
                }
              </table>
            </div>
          }
          <div class="actions">
            <button type="button" class="secondary" (click)="closeDetail()">Đóng</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ReceiptListComponent implements OnDestroy {
  private readonly api = inject(SupplyApiService);
  private readonly actor = inject(ActorService);

  readonly isAdmin = this.actor.isAdmin;
  readonly canOperate = this.actor.canOperate;
  readonly notice = this.actor.adminBlockedMessage;

  readonly statuses = RECEIPT_STATUSES;

  readonly rows = signal<Receipt[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly q = signal('');
  readonly statusFilter = signal<'' | ReceiptStatus>('');
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly suppliers = signal<Supplier[]>([]);

  readonly productOptions = signal<string[]>([]);
  readonly supplierSuggestions = signal<string[]>([]);
  /** Gợi ý mã hàng cho ô chọn sản phẩm: hàng của nhà cung cấp đã gán lên đầu, kèm mã có sẵn. */
  readonly itemProductOptions = computed(() =>
    Array.from(new Set([...this.supplierSuggestions(), ...this.productOptions()].filter((code) => code.length > 0))),
  );
  private productOptionsLoaded = false;

  readonly formOpen = signal(false);
  readonly formLoading = signal(false);
  readonly editing = signal<Receipt | null>(null);
  readonly form = signal<ReceiptFormState>({ supplierId: '', code: '', note: '', items: [{ ...EMPTY_ITEM }] });
  readonly formError = signal('');

  readonly confirmOpen = signal(false);
  readonly confirmTarget = signal<Receipt | null>(null);
  readonly confirmRows = signal<ConfirmRow[]>([]);
  readonly confirmError = signal('');

  readonly detailOpen = signal(false);
  readonly detailTarget = signal<Receipt | null>(null);
  readonly detailItems = signal<ReceiptItem[]>([]);
  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly detailTotal = computed(() =>
    this.detailItems().reduce((sum, item) => sum + Number(item.lineTotal || 0), 0),
  );

  constructor() {
    this.loadSuppliers();
    this.load();
  }

  statusLabel(status: ReceiptStatus): string {
    switch (status) {
      case 'DRAFT':
        return 'Nháp';
      case 'CONFIRMING':
        return 'Đang cộng kho';
      case 'CONFIRMED':
        return 'Đã nhập kho';
      case 'CANCELLED':
        return 'Đã hủy';
    }
  }

  onSearchInput(event: Event): void {
    this.q.set((event.target as HTMLInputElement).value);
    this.scheduleSearch();
  }

  /** Nhấn Enter trong ô tìm kiếm: tìm ngay, không chờ debounce. */
  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as '' | ReceiptStatus);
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
      .listReceipts({
        page: this.page(),
        pageSize: this.pageSize,
        q: this.q().trim() || undefined,
        status: this.statusFilter() || undefined,
      })
      .subscribe({
        next: (result) => {
          this.rows.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(apiErrorMessage(error, 'Không tải được danh sách phiếu nhập.'));
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }

  private loadSuppliers(): void {
    this.api.listSuppliers({ pageSize: 100, status: 'ACTIVE' }).subscribe({
      next: (result) => this.suppliers.set(result.data),
      error: () => this.suppliers.set([]),
    });
  }

  openCreate(): void {
    this.editing.set(null);
    this.form.set({ supplierId: '', code: '', note: '', items: [{ ...EMPTY_ITEM }] });
    this.formError.set('');
    this.supplierSuggestions.set([]);
    this.loadProductOptions();
    this.formOpen.set(true);
  }

  openEdit(receipt: Receipt): void {
    this.editing.set(receipt);
    this.formError.set('');
    this.form.set({ supplierId: receipt.supplierId, code: receipt.code, note: receipt.note ?? '', items: [] });
    this.loadProductOptions();
    this.loadSupplierSuggestions(receipt.supplierId);
    this.formOpen.set(true);
    this.formLoading.set(true);
    this.api.getReceipt(receipt.id).subscribe({
      next: (full) => {
        this.form.set({
          supplierId: full.supplierId,
          code: full.code,
          note: full.note ?? '',
          items: (full.items ?? []).map((item) => ({
            productId: item.productId,
            productName: item.productName,
            unitName: item.unitName,
            plannedQty: item.plannedQty,
            acceptedQty: item.acceptedQty,
            unitCost: item.unitCost,
            note: item.note ?? '',
          })),
        });
        if ((full.items ?? []).length === 0) {
          this.addItem();
        }
        this.formLoading.set(false);
      },
      error: (error) => {
        this.formError.set(apiErrorMessage(error, 'Không tải được chi tiết phiếu nhập.'));
        this.formLoading.set(false);
      },
    });
  }

  closeForm(): void {
    if (this.busy()) {
      return;
    }
    this.formOpen.set(false);
    this.editing.set(null);
  }

  patchForm(key: 'supplierId' | 'code' | 'note', event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.form.update((current) => ({ ...current, [key]: value }));
    if (key === 'supplierId') {
      this.loadSupplierSuggestions(value);
    }
  }

  /** Nạp một lần danh sách mã hàng gợi ý (tồn kho + danh mục) cho ô chọn sản phẩm. */
  private loadProductOptions(): void {
    if (this.productOptionsLoaded) {
      return;
    }
    this.productOptionsLoaded = true;
    this.api.listProductCodes().subscribe({
      next: (codes) => this.productOptions.set(codes),
      error: () => this.productOptions.set([]),
    });
  }

  /** Ưu tiên gợi ý các mặt hàng nhà cung cấp đã gán khi lập phiếu nhập. */
  private loadSupplierSuggestions(supplierId: string): void {
    if (supplierId.trim().length === 0) {
      this.supplierSuggestions.set([]);
      return;
    }
    this.api.listSupplierProducts(supplierId).subscribe({
      next: (products) => this.supplierSuggestions.set(products.map((product) => product.productId)),
      error: () => this.supplierSuggestions.set([]),
    });
  }

  addItem(): void {
    this.form.update((current) => ({ ...current, items: [...current.items, { ...EMPTY_ITEM }] }));
  }

  removeItem(index: number): void {
    this.form.update((current) => ({ ...current, items: current.items.filter((_, i) => i !== index) }));
  }

  patchItem(index: number, key: keyof ReceiptItemForm, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.form.update((current) => ({
      ...current,
      items: current.items.map((item, i) => (i === index ? { ...item, [key]: value } : item)),
    }));
  }

  save(): void {
    if (this.busy()) {
      return;
    }
    const state = this.form();
    if (state.supplierId.trim().length === 0) {
      this.formError.set('Vui lòng chọn nhà cung cấp.');
      return;
    }
    const items = this.buildItems(state.items);
    if (items.length === 0) {
      this.formError.set('Phiếu nhập phải có ít nhất một dòng hàng hợp lệ (mã sản phẩm, tên, đơn vị, số lượng, đơn giá).');
      return;
    }

    this.busy.set(true);
    this.formError.set('');
    const current = this.editing();
    const request = current
      ? this.api.updateReceipt(current.id, { note: state.note.trim(), items, expectedVersion: current.version })
      : this.api.createReceipt({
          supplierId: state.supplierId,
          ...(state.code.trim() ? { code: state.code.trim() } : {}),
          note: state.note.trim() || undefined,
          items,
        });

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.formOpen.set(false);
        this.editing.set(null);
        this.load();
      },
      error: (error) => {
        this.formError.set(apiErrorMessage(error, 'Không lưu được phiếu nhập.'));
        this.busy.set(false);
      },
    });
  }

  openConfirm(receipt: Receipt): void {
    this.confirmTarget.set(receipt);
    this.confirmError.set('');
    this.confirmRows.set([]);
    this.confirmOpen.set(true);
    this.api.getReceipt(receipt.id).subscribe({
      next: (full) => {
        this.confirmTarget.set(full);
        this.confirmRows.set(
          (full.items ?? []).map((item) => ({
            itemId: item.id,
            productName: item.productName,
            plannedQty: item.plannedQty,
            acceptedQty: item.acceptedQty,
          })),
        );
      },
      error: (error) => {
        this.confirmError.set(apiErrorMessage(error, 'Không tải được chi tiết phiếu nhập.'));
      },
    });
  }

  closeConfirm(): void {
    if (this.busy()) {
      return;
    }
    this.confirmOpen.set(false);
    this.confirmTarget.set(null);
    this.confirmRows.set([]);
  }

  /** Mở modal xem lại chi tiết phiếu (mặt hàng, số thực nhận, tổng tiền) ở dạng chỉ đọc. */
  openDetail(receipt: Receipt): void {
    this.detailTarget.set(receipt);
    this.detailItems.set([]);
    this.detailError.set('');
    this.detailOpen.set(true);
    this.detailLoading.set(true);
    this.api.getReceipt(receipt.id).subscribe({
      next: (full) => {
        this.detailTarget.set(full);
        this.detailItems.set(full.items ?? []);
        this.detailLoading.set(false);
      },
      error: (error) => {
        this.detailError.set(apiErrorMessage(error, 'Không tải được chi tiết phiếu nhập.'));
        this.detailLoading.set(false);
      },
    });
  }

  closeDetail(): void {
    this.detailOpen.set(false);
    this.detailTarget.set(null);
    this.detailItems.set([]);
    this.detailError.set('');
  }

  patchConfirmRow(index: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.confirmRows.update((rows) => rows.map((row, i) => (i === index ? { ...row, acceptedQty: value } : row)));
  }

  confirmReceipt(): void {
    const target = this.confirmTarget();
    if (!target || this.busy()) {
      return;
    }
    const items: ConfirmReceiptItem[] = this.confirmRows()
      .filter((row) => row.acceptedQty.trim().length > 0)
      .map((row) => ({ itemId: row.itemId, acceptedQty: row.acceptedQty.trim() }));

    this.busy.set(true);
    this.confirmError.set('');
    this.api.confirmReceipt(target.id, { items, expectedVersion: target.version }).subscribe({
      next: () => {
        this.busy.set(false);
        this.confirmOpen.set(false);
        this.confirmTarget.set(null);
        this.load();
      },
      error: (error) => {
        this.confirmError.set(apiErrorMessage(error, 'Không xác nhận được nhập kho.'));
        this.busy.set(false);
      },
    });
  }

  cancelReceipt(receipt: Receipt): void {
    if (this.busy()) {
      return;
    }
    const confirmed = window.confirm(`Hủy phiếu nháp "${receipt.code}"? Thao tác này không thể hoàn tác.`);
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.api.cancelReceipt(receipt.id, { expectedVersion: receipt.version }).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, 'Không hủy được phiếu nhập.'));
        this.busy.set(false);
      },
    });
  }

  private buildItems(items: ReceiptItemForm[]): ReceiptItemInput[] {
    return items
      .filter((item) => item.productId.trim().length > 0)
      .map((item) => ({
        productId: item.productId.trim(),
        productName: item.productName.trim(),
        unitName: item.unitName.trim(),
        plannedQty: item.plannedQty.trim(),
        ...(item.acceptedQty.trim() ? { acceptedQty: item.acceptedQty.trim() } : {}),
        unitCost: item.unitCost.trim(),
        ...(item.note.trim() ? { note: item.note.trim() } : {}),
      }));
  }
}
