import { CurrencyPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthState, apiErrorMessage } from '../../../../../shared/auth-state';
import { CatalogApiService, type CatalogCategory, type CatalogProduct, type ProductDraft } from './catalog-api.service';

const emptyDraft = (): ProductDraft => ({ id: '', name: '', categoryId: '', unit: '', price: 0, brand: '', specification: '' });

@Component({
  standalone: true,
  imports: [CurrencyPipe, FormsModule],
  templateUrl: './catalog-management.component.html',
  styleUrl: './catalog-management.component.css',
})
export class CatalogManagementComponent {
  private readonly api = inject(CatalogApiService);
  private readonly auth = inject(AuthState);
  readonly products = signal<CatalogProduct[] | null>(null);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly deletingId = signal('');
  readonly editingId = signal('');
  readonly formOpen = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  draft = emptyDraft();

  constructor() { this.load(); }

  isOwner() { return this.auth.hasRole('OWNER'); }
  startCreate() {
    this.resetMessages();
    this.editingId.set('');
    this.draft = { ...emptyDraft(), categoryId: this.categories()[0]?.id ?? '' };
    this.formOpen.set(true);
  }

  startEdit(product: CatalogProduct) {
    this.resetMessages();
    this.editingId.set(product.id);
    this.draft = { id: product.id, name: product.name, categoryId: product.categoryId, unit: product.unit,
      price: product.price, brand: product.brand ?? '', specification: product.specification ?? '' };
    this.formOpen.set(true);
  }

  cancelEdit() { this.formOpen.set(false); this.editingId.set(''); this.draft = emptyDraft(); this.resetMessages(); }

  save() {
    if (this.saving()) return;
    this.resetMessages();
    this.saving.set(true);
    const id = this.editingId();
    const request = id
      ? this.api.updateProduct(id, { name: this.draft.name, categoryId: this.draft.categoryId, unit: this.draft.unit,
        price: Number(this.draft.price), brand: this.draft.brand ?? '', specification: this.draft.specification ?? '' })
      : this.api.createProduct({ ...this.draft, price: Number(this.draft.price) });
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.success.set(id ? 'Đã cập nhật sản phẩm.' : 'Đã thêm sản phẩm.');
        this.load(false);
      },
      error: error => { this.saving.set(false); this.error.set(apiErrorMessage(error, 'Không lưu được sản phẩm.')); },
    });
  }

  remove(product: CatalogProduct) {
    if (this.deletingId()) return;
    if (!window.confirm(`Xóa sản phẩm “${product.name}” (${product.id})?`)) return;
    this.resetMessages();
    this.deletingId.set(product.id);
    this.api.deleteProduct(product.id).subscribe({
      next: () => { this.deletingId.set(''); this.success.set('Đã xóa sản phẩm.'); this.load(false); },
      error: error => { this.deletingId.set(''); this.error.set(apiErrorMessage(error, 'Không xóa được sản phẩm.')); },
    });
  }

  load(showLoading = true) {
    if (showLoading) this.loading.set(true);
    this.error.set('');
    this.api.products().subscribe({
      next: rows => { this.products.set(rows); this.loading.set(false); },
      error: error => { this.error.set(apiErrorMessage(error, 'Không tải được danh sách sản phẩm.')); this.loading.set(false); },
    });
    this.api.categories().subscribe({
      next: rows => this.categories.set(rows),
      error: error => this.error.set(apiErrorMessage(error, 'Không tải được danh mục sản phẩm.')),
    });
  }

  private resetMessages() { this.error.set(''); this.success.set(''); }
}
