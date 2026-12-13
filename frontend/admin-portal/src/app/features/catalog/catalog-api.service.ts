import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface CatalogProduct {
  id: string;
  name: string;
  categoryId: string;
  category: string;
  unit: string;
  price: number;
  brand?: string;
  specification?: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
}

export type ProductDraft = Pick<CatalogProduct, 'id' | 'name' | 'categoryId' | 'unit' | 'price'> &
  Pick<CatalogProduct, 'brand' | 'specification'>;

@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly http = inject(HttpClient);

  products() { return this.http.get<CatalogProduct[]>('/api/products'); }
  categories() { return this.http.get<CatalogCategory[]>('/api/categories'); }
  createProduct(input: ProductDraft) { return this.http.post<CatalogProduct>('/api/products', input); }
  updateProduct(id: string, input: Omit<ProductDraft, 'id'>) {
    return this.http.patch<CatalogProduct>(`/api/products/${encodeURIComponent(id)}`, input);
  }
  deleteProduct(id: string) { return this.http.delete<{ id: string; deleted: true }>(`/api/products/${encodeURIComponent(id)}`); }
}
