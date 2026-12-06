import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActorService } from '../../../core/services/actor.service';
import { apiErrorMessage, type PageMeta } from '../../../core/services/api.service';
import {
  SupplyApiService,
  SUPPLIER_STATUSES,
  type Supplier,
  type SupplierStatus,
} from '../supply-api.service';

interface SupplierFormState {
  code: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  contactName: string;
  status: string;
}

interface ProductRow {
  productId: string;
  supplierSku: string;
}

const EMPTY_FORM: SupplierFormState = {
  code: '',
  name: '',
  phone: '',
  email: '',
  address: '',
  contactName: '',
  status: 'ACTIVE',
};

/** Quản lý Nhà cung cấp: tìm kiếm/lọc, thêm/sửa, gán sản phẩm cung ứng, ngừng hợp tác. */
@Component({
  selector: 'app-supplier-list',
  template: `
    <div class="page-head">
      <div>
        <h1>Nhà cung cấp</h1>
        <p class="subtitle">Hồ sơ nhà cung cấp, danh mục sản phẩm cung ứng và trạng thái hợp tác.</p>
      </div>
    </div>

    @if (isAdmin()) {
      <p class="notice" role="alert">{{ notice }}</p>
    }

    <div class="filters">
      <input
        type="text"
        placeholder="Tìm theo mã hoặc tên nhà cung cấp..."
        [value]="q()"
        (input)="onSearch($event)"
        (keydown.enter)="onSearchNow()"
        aria-label="Tìm nhà cung cấp"
      />
      <select [value]="statusFilter()" (change)="onStatusChange($event)" aria-label="Lọc theo trạng thái">
        <option value="">Tất cả trạng thái</option>
        @for (status of statuses; track status) {
          <option [value]="status">{{ statusLabel(status) }}</option>
        }
      </select>
      @if (canManage()) {
        <button type="button" class="push-right" (click)="openCreate()" [disabled]="loading()">
          <span aria-hidden="true">＋</span> Thêm nhà cung cấp
        </button>
      }
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }

    @if (loading()) {
      <p class="muted">Đang tải nhà cung cấp…</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Mã</th>
              <th scope="col">Tên nhà cung cấp</th>
              <th scope="col">Liên hệ</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (supplier of rows(); track supplier.id) {
              <tr>
                <td><span class="code">{{ supplier.code }}</span></td>
                <td>{{ supplier.name }}</td>
                <td>
                  <div>{{ supplier.contactName || '—' }}</div>
                  <div class="muted">{{ supplier.phone || '' }} {{ supplier.email || '' }}</div>
                </td>
                <td>
                  <span
                    class="badge"
                    [class.badge-ok]="supplier.status === 'ACTIVE'"
                    [class.badge-muted]="supplier.status !== 'ACTIVE'"
                  >
                    {{ statusLabel(supplier.status) }}
                  </span>
                </td>
                <td>
                  <div class="btn-group icon-actions">
                    @if (canManage()) {
                      <button
                        type="button"
                        class="secondary icon-btn"
                        (click)="openEdit(supplier)"
                        [disabled]="busy()"
                        title="Sửa thông tin"
                        aria-label="Sửa thông tin"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        class="secondary icon-btn"
                        (click)="openProducts(supplier)"
                        [disabled]="busy()"
                        title="Gán sản phẩm cung ứng"
                        aria-label="Gán sản phẩm cung ứng"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M21 8l-9-5-9 5 9 5 9-5z" />
                          <path d="M3 8v8l9 5 9-5V8" />
                          <path d="M12 13v8" />
                        </svg>
                      </button>
                      @if (supplier.status === 'ACTIVE') {
                        <button
                          type="button"
                          class="danger icon-btn"
                          (click)="deactivate(supplier)"
                          [disabled]="busy()"
                          title="Ngừng hợp tác (Xóa mềm)"
                          aria-label="Ngừng hợp tác (Xóa mềm)"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M3 6h18" />
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6M14 11v6" />
                          </svg>
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="secondary icon-btn"
                          (click)="reactivate(supplier)"
                          [disabled]="busy()"
                          title="Kích hoạt lại hợp tác"
                          aria-label="Kích hoạt lại hợp tác"
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                            <path d="M3 3v5h5" />
                          </svg>
                        </button>
                      }
                    } @else {
                      <span class="muted">Chỉ xem</span>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="empty">Chưa có nhà cung cấp phù hợp.</td>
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
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>{{ editing() ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp' }}</h2>
            <button type="button" class="modal-close" (click)="closeForm()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          @if (formError()) {
            <p class="error" role="alert">{{ formError() }}</p>
          }
          <div class="form-grid">
            <label class="field">
              Mã nhà cung cấp
              <input [value]="form().code" [disabled]="editing() !== null" (input)="patchForm('code', $event)" />
            </label>
            <label class="field">
              Tên nhà cung cấp
              <input [value]="form().name" (input)="patchForm('name', $event)" />
            </label>
            <label class="field">
              Người liên hệ
              <input [value]="form().contactName" (input)="patchForm('contactName', $event)" />
            </label>
            <label class="field">
              Điện thoại
              <input [value]="form().phone" (input)="patchForm('phone', $event)" />
            </label>
            <label class="field">
              Trạng thái hợp tác
              <select [value]="form().status" (change)="patchForm('status', $event)">
                <option value="ACTIVE">Đang hợp tác</option>
                <option value="INACTIVE">Ngừng hợp tác</option>
              </select>
            </label>
            <label class="field span-2">
              Email
              <input type="email" [value]="form().email" (input)="patchForm('email', $event)" />
            </label>
            <label class="field span-2">
              Địa chỉ
              <input [value]="form().address" (input)="patchForm('address', $event)" />
            </label>
          </div>
          <div class="actions">
            <button type="button" (click)="save()" [disabled]="busy()">
              {{ busy() ? 'Đang lưu…' : 'Lưu' }}
            </button>
            <button type="button" class="secondary" (click)="closeForm()" [disabled]="busy()">Hủy</button>
          </div>
        </div>
      </div>
    }

    @if (productsOpen()) {
      <div class="modal-backdrop">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Gán danh mục sản phẩm · {{ productsFor()?.name }}</h2>
            <button type="button" class="modal-close" (click)="closeProducts()" [disabled]="productsBusy()" aria-label="Đóng">✕</button>
          </div>
          @if (productsError()) {
            <p class="error" role="alert">{{ productsError() }}</p>
          }
          @if (productsLoading()) {
            <p class="muted">Đang tải danh mục…</p>
          } @else {
            <datalist id="product-options">
              @for (code of productOptions(); track code) {
                <option [value]="code"></option>
              }
            </datalist>
            <div class="section-head">
              <h3>Danh sách sản phẩm cung ứng</h3>
              <button type="button" class="secondary btn-sm" (click)="addProductRow()" [disabled]="productsBusy()">
                ＋ Thêm dòng sản phẩm
              </button>
            </div>
            @for (row of productRows(); track $index) {
              <div class="row-grid">
                <input
                  list="product-options"
                  placeholder="Chọn hoặc nhập mã sản phẩm"
                  [value]="row.productId"
                  (input)="patchProductRow($index, 'productId', $event)"
                  aria-label="Mã sản phẩm"
                />
                <input
                  placeholder="Mã SKU phía nhà cung cấp"
                  [value]="row.supplierSku"
                  (input)="patchProductRow($index, 'supplierSku', $event)"
                  aria-label="Mã SKU nhà cung cấp"
                />
                <button
                  type="button"
                  class="danger icon-btn"
                  (click)="removeProductRow($index)"
                  [disabled]="productsBusy()"
                  title="Xóa dòng sản phẩm"
                  aria-label="Xóa dòng sản phẩm"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M3 6h18" />
                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6M14 11v6" />
                  </svg>
                </button>
              </div>
            } @empty {
              <p class="muted">Chưa gán sản phẩm nào.</p>
            }
          }
          <div class="actions">
            <button type="button" (click)="saveProducts()" [disabled]="productsBusy() || productsLoading()">
              {{ productsBusy() ? 'Đang lưu…' : 'Lưu danh mục' }}
            </button>
            <button type="button" class="secondary" (click)="closeProducts()" [disabled]="productsBusy()">Đóng</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class SupplierListComponent implements OnDestroy {
  private readonly api = inject(SupplyApiService);
  private readonly actor = inject(ActorService);

  readonly statuses = SUPPLIER_STATUSES;
  readonly isAdmin = this.actor.isAdmin;
  readonly notice = this.actor.adminBlockedMessage;
  readonly canManage = this.actor.canManageSuppliers;

  readonly rows = signal<Supplier[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly busy = signal(false);

  readonly q = signal('');
  readonly statusFilter = signal<'' | SupplierStatus>('');
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly formOpen = signal(false);
  readonly editing = signal<Supplier | null>(null);
  readonly form = signal<SupplierFormState>({ ...EMPTY_FORM });
  readonly formError = signal('');

  readonly productsOpen = signal(false);
  readonly productsFor = signal<Supplier | null>(null);
  readonly productRows = signal<ProductRow[]>([]);
  readonly productOptions = signal<string[]>([]);
  readonly productsLoading = signal(false);
  readonly productsBusy = signal(false);
  readonly productsError = signal('');
  private productOptionsLoaded = false;

  constructor() {
    this.load();
  }

  statusLabel(status: SupplierStatus): string {
    return status === 'ACTIVE' ? 'Đang hợp tác' : 'Ngừng hợp tác';
  }

  onSearch(event: Event): void {
    this.q.set(this.readValue(event));
    this.scheduleSearch();
  }

  /** Nhấn Enter trong ô tìm kiếm: tìm ngay, không chờ debounce. */
  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(this.readValue(event) as '' | SupplierStatus);
    this.applyFilters();
  }

  /** Đặt lại về trang 1 rồi tải lại danh sách theo bộ lọc hiện tại. */
  applyFilters(): void {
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
      this.applyFilters();
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = undefined;
      this.applyFilters();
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
      .listSuppliers({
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
          this.error.set(apiErrorMessage(error, 'Không tải được danh sách nhà cung cấp.'));
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }

  openCreate(): void {
    if (!this.canManage()) {
      return;
    }
    this.form.set({ ...EMPTY_FORM });
    this.editing.set(null);
    this.formError.set('');
    this.formOpen.set(true);
  }

  openEdit(supplier: Supplier): void {
    this.form.set({
      code: supplier.code,
      name: supplier.name,
      phone: supplier.phone ?? '',
      email: supplier.email ?? '',
      address: supplier.address ?? '',
      contactName: supplier.contactName ?? '',
      status: supplier.status,
    });
    this.editing.set(supplier);
    this.formError.set('');
    this.formOpen.set(true);
  }

  closeForm(): void {
    if (this.busy()) {
      return;
    }
    this.formOpen.set(false);
  }

  patchForm(key: keyof SupplierFormState, event: Event): void {
    const value = this.readValue(event);
    this.form.update((current) => ({ ...current, [key]: value }));
  }

  save(): void {
    if (this.busy()) {
      return;
    }
    const form = this.form();
    if (form.code.trim().length === 0 || form.name.trim().length === 0) {
      this.formError.set('Vui lòng nhập mã và tên nhà cung cấp.');
      return;
    }

    this.busy.set(true);
    this.formError.set('');

    const current = this.editing();
    const request = current
      ? this.api.updateSupplier(current.id, {
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          address: form.address.trim(),
          contactName: form.contactName.trim(),
          status: form.status as SupplierStatus,
          expectedVersion: current.version,
        })
      : this.api.createSupplier({
          code: form.code.trim(),
          name: form.name.trim(),
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          address: form.address.trim() || undefined,
          contactName: form.contactName.trim() || undefined,
        });

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.formOpen.set(false);
        this.load();
      },
      error: (error) => {
        this.formError.set(apiErrorMessage(error, 'Không lưu được nhà cung cấp.'));
        this.busy.set(false);
      },
    });
  }

  /** Ngừng hợp tác (xóa mềm): chỉ đổi trạng thái sang INACTIVE, giữ nguyên lịch sử. */
  deactivate(supplier: Supplier): void {
    if (this.busy()) {
      return;
    }
    const confirmed = window.confirm(
      `Ngừng hợp tác với "${supplier.name}"? Chỉ đổi trạng thái sang INACTIVE và giữ nguyên toàn bộ lịch sử (không xóa vật lý).`,
    );
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.api.updateSupplier(supplier.id, { status: 'INACTIVE', expectedVersion: supplier.version }).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, 'Không đổi được trạng thái nhà cung cấp.'));
        this.busy.set(false);
      },
    });
  }

  /** Kích hoạt lại hợp tác: đưa nhà cung cấp từ INACTIVE về ACTIVE. */
  reactivate(supplier: Supplier): void {
    if (this.busy()) {
      return;
    }
    const confirmed = window.confirm(`Kích hoạt lại hợp tác với "${supplier.name}"?`);
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.api.updateSupplier(supplier.id, { status: 'ACTIVE', expectedVersion: supplier.version }).subscribe({
      next: () => {
        this.busy.set(false);
        this.load();
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, 'Không đổi được trạng thái nhà cung cấp.'));
        this.busy.set(false);
      },
    });
  }

  openProducts(supplier: Supplier): void {
    this.productsFor.set(supplier);
    this.productsOpen.set(true);
    this.productsError.set('');
    this.loadProductOptions();
    this.productsLoading.set(true);
    this.productRows.set([]);
    this.api.listSupplierProducts(supplier.id).subscribe({
      next: (products) => {
        this.productRows.set(
          products.map((product) => ({ productId: product.productId, supplierSku: product.supplierSku ?? '' })),
        );
        this.productsLoading.set(false);
      },
      error: (error) => {
        this.productsError.set(apiErrorMessage(error, 'Không tải được danh mục sản phẩm cung ứng.'));
        this.productsLoading.set(false);
      },
    });
  }

  closeProducts(): void {
    if (this.productsBusy()) {
      return;
    }
    this.productsOpen.set(false);
    this.productsFor.set(null);
    this.productRows.set([]);
  }

  addProductRow(): void {
    this.productRows.update((rows) => [...rows, { productId: '', supplierSku: '' }]);
  }

  removeProductRow(index: number): void {
    this.productRows.update((rows) => rows.filter((_, position) => position !== index));
  }

  patchProductRow(index: number, key: keyof ProductRow, event: Event): void {
    const value = this.readValue(event);
    this.productRows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, [key]: value } : row)),
    );
  }

  saveProducts(): void {
    const supplier = this.productsFor();
    if (!supplier || this.productsBusy()) {
      return;
    }
    const products = this.productRows()
      .map((row) => ({ productId: row.productId.trim(), supplierSku: row.supplierSku.trim() }))
      .filter((row) => row.productId.length > 0)
      .map((row) => (row.supplierSku.length > 0 ? row : { productId: row.productId }));

    this.productsBusy.set(true);
    this.productsError.set('');
    this.api.replaceSupplierProducts(supplier.id, products).subscribe({
      next: (saved) => {
        this.productRows.set(
          saved.map((product) => ({ productId: product.productId, supplierSku: product.supplierSku ?? '' })),
        );
        this.productsBusy.set(false);
      },
      error: (error) => {
        this.productsError.set(apiErrorMessage(error, 'Không lưu được danh mục sản phẩm cung ứng.'));
        this.productsBusy.set(false);
      },
    });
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

  private readValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
