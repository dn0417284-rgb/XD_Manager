import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { ApiService, type ListResult, type QueryParams } from '../../core/services/api.service';

// --- Kiểu dữ liệu Supply ---------------------------------------------------

export type SupplierStatus = 'ACTIVE' | 'INACTIVE';
export const SUPPLIER_STATUSES: readonly SupplierStatus[] = ['ACTIVE', 'INACTIVE'];

export interface Supplier {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly contactName: string | null;
  readonly status: SupplierStatus;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SupplierProduct {
  readonly productId: string;
  readonly supplierSku: string | null;
  readonly createdAt: string;
}

export interface SupplierInput {
  code: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  contactName?: string;
}

export interface SupplierUpdate {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  contactName?: string;
  status?: SupplierStatus;
  expectedVersion?: number;
}

export interface SupplierProductInput {
  productId: string;
  supplierSku?: string;
}

export type ReceiptStatus = 'DRAFT' | 'CONFIRMING' | 'CONFIRMED' | 'CANCELLED';
export const RECEIPT_STATUSES: readonly ReceiptStatus[] = [
  'DRAFT',
  'CONFIRMING',
  'CONFIRMED',
  'CANCELLED',
];

export interface ReceiptItem {
  readonly id: string;
  readonly receiptId: string;
  readonly productId: string;
  readonly productName: string;
  readonly unitName: string;
  readonly plannedQty: string;
  readonly acceptedQty: string;
  readonly unitCost: string;
  readonly lineTotal: string;
  readonly note: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Receipt {
  readonly id: string;
  readonly code: string;
  readonly supplierId: string;
  readonly supplierCode: string;
  readonly supplierName: string;
  readonly status: ReceiptStatus;
  readonly note: string | null;
  readonly confirmedAt: string | null;
  readonly inventoryOperationId: string | null;
  readonly version: number;
  readonly createdBy: string | null;
  readonly confirmedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items?: ReceiptItem[];
}

export interface ReceiptItemInput {
  productId: string;
  productName: string;
  unitName: string;
  plannedQty: string;
  acceptedQty?: string;
  unitCost: string;
  note?: string;
}

export interface ReceiptInput {
  supplierId: string;
  code?: string;
  note?: string;
  items: ReceiptItemInput[];
}

export interface ReceiptUpdate {
  note?: string;
  items?: ReceiptItemInput[];
  expectedVersion?: number;
}

export interface ConfirmReceiptItem {
  itemId: string;
  acceptedQty: string;
  note?: string;
}

export interface ConfirmReceiptInput {
  items?: ConfirmReceiptItem[];
  expectedVersion?: number;
}

export interface ConfirmReceiptResult {
  readonly id: string;
  readonly operationId: string;
  readonly status: ReceiptStatus;
  readonly statusUrl: string;
}

const BASE = '/api/v1';

/** Lớp gọi API phân hệ Supply: Nhà cung cấp và Phiếu nhập. */
@Injectable({ providedIn: 'root' })
export class SupplyApiService {
  private readonly api = inject(ApiService);

  listSuppliers(query: QueryParams): Observable<ListResult<Supplier>> {
    return this.api.list<Supplier>(`${BASE}/suppliers`, query);
  }

  createSupplier(input: SupplierInput): Observable<Supplier> {
    return this.api.post<Supplier>(`${BASE}/suppliers`, input);
  }

  updateSupplier(id: string, input: SupplierUpdate): Observable<Supplier> {
    return this.api.patch<Supplier>(`${BASE}/suppliers/${id}`, input);
  }

  listSupplierProducts(id: string): Observable<SupplierProduct[]> {
    return this.api.item<SupplierProduct[]>(`${BASE}/suppliers/${id}/products`);
  }

  replaceSupplierProducts(id: string, products: SupplierProductInput[]): Observable<SupplierProduct[]> {
    return this.api.put<SupplierProduct[]>(`${BASE}/suppliers/${id}/products`, { products });
  }

  /**
   * Nạp danh sách mã hàng gợi ý cho ô chọn sản phẩm (datalist):
   * - Ưu tiên các mã đang có tồn kho: GET /api/v1/inventory/balances.
   * - Bổ sung mã từ danh mục: GET /api/products (bắt lỗi im lặng nếu service đang tắt).
   * Người dùng vẫn có thể tự gõ mã mới ngoài danh sách.
   */
  listProductCodes(): Observable<string[]> {
    const inventory$ = this.api
      .list<{ productId: string }>('/api/v1/inventory/balances', { pageSize: 200 })
      .pipe(
        map((result) => result.data.map((row) => row.productId)),
        catchError(() => of([] as string[])),
      );
    const catalog$ = this.api.getArray<{ id: string }>('/api/products').pipe(
      map((products) => products.map((product) => product.id)),
      catchError(() => of([] as string[])),
    );
    return forkJoin([inventory$, catalog$]).pipe(
      map(([inventory, catalog]) =>
        Array.from(
          new Set(
            [...inventory, ...catalog].map((code) => code.trim()).filter((code) => code.length > 0),
          ),
        ),
      ),
    );
  }

  listReceipts(query: QueryParams): Observable<ListResult<Receipt>> {
    return this.api.list<Receipt>(`${BASE}/receipts`, query);
  }

  getReceipt(id: string): Observable<Receipt> {
    return this.api.item<Receipt>(`${BASE}/receipts/${id}`);
  }

  createReceipt(input: ReceiptInput): Observable<Receipt> {
    return this.api.post<Receipt>(`${BASE}/receipts`, input);
  }

  updateReceipt(id: string, input: ReceiptUpdate): Observable<Receipt> {
    return this.api.patch<Receipt>(`${BASE}/receipts/${id}`, input);
  }

  confirmReceipt(id: string, input: ConfirmReceiptInput): Observable<ConfirmReceiptResult> {
    return this.api.post<ConfirmReceiptResult>(`${BASE}/receipts/${id}/confirm`, input);
  }

  cancelReceipt(id: string, input: { reason?: string; expectedVersion?: number }): Observable<Receipt> {
    return this.api.post<Receipt>(`${BASE}/receipts/${id}/cancel`, input);
  }
}
