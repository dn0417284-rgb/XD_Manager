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


@Component({
  selector: 'app-supplier-list',
  templateUrl: './supplier-list.component.html',
  styleUrl: './supplier-list.component.css',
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


  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(this.readValue(event) as '' | SupplierStatus);
    this.applyFilters();
  }


  applyFilters(): void {
    this.page.set(1);
    this.load();
  }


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
