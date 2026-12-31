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


@Component({
  selector: 'app-receipt-list',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './receipt-list.component.html',
  styleUrl: './receipt-list.component.css',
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


  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as '' | ReceiptStatus);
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
