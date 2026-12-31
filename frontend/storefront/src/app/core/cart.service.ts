import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Product } from '../../../../shared/api';
import { AuthState } from '../../../../shared/auth-state';
import { catchError, forkJoin, Observable, of } from 'rxjs';
import { StorefrontApiService } from './storefront-api.service';

type CartEntry = { product: Product; quantity: number };

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly auth = inject(AuthState);
  private readonly api = inject(StorefrontApiService);
  private readonly entries = signal<CartEntry[]>([]);
  private activeStorageKey = '';
  private activeCustomerId = '';
  private loadGeneration = 0;
  private mutationVersion = 0;
  readonly items = this.entries.asReadonly();
  readonly syncing = signal(false);
  readonly syncError = signal('');
  readonly toast = signal('');
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  readonly count = computed(() => this.items().reduce((sum, item) => sum + item.quantity, 0));
  readonly total = computed(() => this.items().reduce((sum, item) => sum + item.product.price * item.quantity, 0));

  constructor() {
    effect(() => {
      const user = this.auth.user();
      const customerId = user?.roles.includes('CUSTOMER') ? user.id : '';
      const key = this.storageKey(user?.id ?? null);
      if (key === this.activeStorageKey && customerId === this.activeCustomerId) return;
      this.activeStorageKey = key;
      this.activeCustomerId = customerId;
      const generation = ++this.loadGeneration;
      const mutationAtLoad = this.mutationVersion;
      this.syncError.set('');
      if (!customerId) {
        this.syncing.set(false);
        this.entries.set(this.readCart(key));
        return;
      }
      this.syncing.set(true);
      this.entries.set([]);
      this.api.cart().subscribe({
        next: cart => {
          if (generation !== this.loadGeneration) return;
          this.syncing.set(false);
          if (mutationAtLoad !== this.mutationVersion) {
            const current = this.entries();
            this.writeCart(key, current);
            this.reconcileServerCart(current, cart.items, customerId);
            return;
          }
          const valid = this.validateEntries(cart.items);
          this.entries.set(valid);
          this.writeCart(key, valid);
        },
        error: () => {
          if (generation !== this.loadGeneration) return;
          this.syncing.set(false);
          this.entries.set(this.readCart(key));
          this.syncError.set('Không đồng bộ được giỏ hàng với máy chủ. Các thay đổi hiện tại vẫn được giữ trên thiết bị này.');
        },
      });
    });
  }

  add(product: Product, quantity = 1) {
    if (!Number.isInteger(quantity) || quantity < 1) return;
    const current = this.items().find(item => item.product.id === product.id);
    const nextQuantity = Math.min((current?.quantity ?? 0) + quantity, 1000);
    this.update(items => current
      ? items.map(item => item.product.id === product.id ? { product, quantity: nextQuantity } : item)
      : [...items, { product, quantity: nextQuantity }]);
    this.syncItem(product.id, nextQuantity);
    this.toast.set(`\u0110\u00e3 th\u00eam ${quantity} s\u1ea3n ph\u1ea9m ${product.name} v\u00e0o gi\u1ecf h\u00e0ng!`);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 3000);
  }

  setQuantity(id: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) return;
    this.update(items => items.map(item => item.product.id === id ? { ...item, quantity } : item));
    this.syncItem(id, quantity);
  }

  remove(id: string) {
    this.update(items => items.filter(item => item.product.id !== id));
    if (this.activeCustomerId) this.api.removeCartItem(id).subscribe({ error: () => this.setSyncError() });
  }

  clear(): Observable<unknown> {
    this.update(() => []);
    if (!this.activeCustomerId) return of(null);
    return this.api.clearCart().pipe(
      catchError(() => { this.setSyncError(); return of(null); }),
    );
  }

  private syncItem(id: string, quantity: number) {
    if (!this.activeCustomerId) return;
    this.api.setCartItem(id, quantity).subscribe({
      next: () => this.syncError.set(''),
      error: () => this.setSyncError(),
    });
  }

  private reconcileServerCart(local: CartEntry[], server: CartEntry[], customerId: string) {
    const localById = new Map(local.map(item => [item.product.id, item]));
    const serverById = new Map(server.map(item => [item.product.id, item]));
    const ids = new Set([...localById.keys(), ...serverById.keys()]);
    const requests: Observable<unknown>[] = [];
    for (const id of ids) {
      const localItem = localById.get(id);
      const serverItem = serverById.get(id);
      if (!localItem && serverItem) requests.push(this.api.removeCartItem(id));
      else if (localItem && localItem.quantity !== serverItem?.quantity) requests.push(this.api.setCartItem(id, localItem.quantity));
    }
    if (!requests.length) return;
    forkJoin(requests).subscribe({
      next: () => { if (this.activeCustomerId === customerId) this.syncError.set(''); },
      error: () => { if (this.activeCustomerId === customerId) this.setSyncError(); },
    });
  }

  private update(updater: (items: CartEntry[]) => CartEntry[]) {
    const updated = updater(this.entries());
    this.mutationVersion++;
    this.entries.set(updated);
    this.writeCart(this.activeStorageKey, updated);
  }

  private storageKey(userId: string | null) {
    return `xd-manager:cart:${userId ? `user:${encodeURIComponent(userId)}` : 'guest'}`;
  }

  private readCart(key: string): CartEntry[] {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(stored) ? this.validateEntries(stored) : [];
    } catch { return []; }
  }

  private validateEntries(entries: unknown): CartEntry[] {
    if (!Array.isArray(entries)) return [];
    return entries.filter((entry): entry is CartEntry =>
      !!entry && typeof entry === 'object' &&
      !!(entry as CartEntry).product && typeof (entry as CartEntry).product.id === 'string' &&
      Number.isFinite((entry as CartEntry).product.price) &&
      Number.isInteger((entry as CartEntry).quantity) &&
      (entry as CartEntry).quantity > 0 && (entry as CartEntry).quantity <= 1000,
    );
  }

  private writeCart(key: string, items: CartEntry[]) {
    try { if (key) localStorage.setItem(key, JSON.stringify(items)); } catch {                                                                  }
  }

  private setSyncError() {
    this.syncError.set('Không đồng bộ được giỏ hàng với máy chủ. Các thay đổi hiện tại vẫn được giữ trên thiết bị này.');
  }
}
