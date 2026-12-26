import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, type ListResult, type QueryParams } from '../../core/services/api.service';



export interface StockBalance {
  readonly productId: string;
  readonly onHand: string;
  readonly reserved: string;
  readonly available: string;
  readonly minStock: string;
  readonly lowStock: boolean;
  readonly version: number;
  readonly updatedAt: string;
}

export type MovementType =
  | 'OPENING'
  | 'RECEIPT'
  | 'RETURN'
  | 'RESERVE'
  | 'RELEASE'
  | 'CONSUME'
  | 'ADJUSTMENT';
export const MOVEMENT_TYPES: readonly MovementType[] = [
  'OPENING',
  'RECEIPT',
  'RETURN',
  'RESERVE',
  'RELEASE',
  'CONSUME',
  'ADJUSTMENT',
];

export interface StockMovement {
  readonly id: string;
  readonly operationId: string;
  readonly productId: string;
  readonly movementType: MovementType;
  readonly onHandDelta: string;
  readonly reservedDelta: string;
  readonly note: string | null;
  readonly occurredAt: string;
}

export const DAMAGED_RETURN_CONDITIONS = ['DAMAGED', 'OBSOLETE'] as const;
export type DamagedReturnCondition = (typeof DAMAGED_RETURN_CONDITIONS)[number];

// Hàng hoàn trả hư hỏng / lỗi thời: không nhập lại tồn bán, chỉ ghi nhận để báo cáo.
export interface DamagedReturn {
  readonly id: string;
  readonly reservationId: string | null;
  readonly orderId: string | null;
  readonly productId: string;
  readonly quantity: string;
  readonly condition: DamagedReturnCondition;
  readonly note: string | null;
  readonly createdAt: string;
}

export interface OpeningLine {
  productId: string;
  quantity: string;
  minStock?: string;
}

export interface OpeningInput {
  note?: string;
  lines: OpeningLine[];
}

export interface OpeningResult {
  readonly operationId: string;
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly lines: { productId: string; quantity: string; minStock: string | null }[];
}

export type CountStatus = 'DRAFT' | 'COUNTED' | 'APPROVED' | 'APPLYING' | 'APPLIED' | 'CANCELLED';
export const COUNT_STATUSES: readonly CountStatus[] = [
  'DRAFT',
  'COUNTED',
  'APPROVED',
  'APPLYING',
  'APPLIED',
  'CANCELLED',
];

export interface CountItem {
  readonly productId: string;
  readonly systemQty: string;
  readonly countedQty: string | null;
  readonly difference: string | null;
  readonly reason: string | null;
}

export interface StockCount {
  readonly id: string;
  readonly code: string;
  readonly status: CountStatus;
  readonly note: string | null;
  readonly countedAt: string | null;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly appliedAt: string | null;
  readonly operationId: string | null;
  readonly version: number;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items: CountItem[];
}

export interface CountLineInput {
  productId: string;
  countedQty?: string;
  reason?: string;
}

export interface CountInput {
  code?: string;
  note?: string;
  lines: CountLineInput[];
}

export interface CountUpdate {
  note?: string;
  lines: CountLineInput[];
  expectedVersion?: number;
}

export interface CountAction {
  reason?: string;
  expectedVersion?: number;
}

export interface ApplyCountResult {
  readonly id: string;
  readonly status: CountStatus;
  readonly operationId: string;
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly lines: { productId: string; delta: string }[];
}

const BASE = '/api/v1/inventory';


@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly api = inject(ApiService);

  listBalances(query: QueryParams): Observable<ListResult<StockBalance>> {
    return this.api.list<StockBalance>(`${BASE}/balances`, query);
  }

  setMinStock(productId: string, minStock: string, expectedVersion?: number): Observable<StockBalance> {
    return this.api.patch<StockBalance>(`${BASE}/balances/${productId}/min-stock`, {
      minStock,
      ...(expectedVersion !== undefined ? { expectedVersion } : {}),
    });
  }

  createOpening(input: OpeningInput): Observable<OpeningResult> {
    return this.api.post<OpeningResult>(`${BASE}/openings`, input);
  }

  listMovements(query: QueryParams): Observable<ListResult<StockMovement>> {
    return this.api.list<StockMovement>(`${BASE}/movements`, query);
  }

  listDamagedReturns(query: QueryParams): Observable<ListResult<DamagedReturn>> {
    return this.api.list<DamagedReturn>(`${BASE}/damaged-returns`, query);
  }

  listCounts(query: QueryParams): Observable<ListResult<StockCount>> {
    return this.api.list<StockCount>(`${BASE}/counts`, query);
  }

  createCount(input: CountInput): Observable<StockCount> {
    return this.api.post<StockCount>(`${BASE}/counts`, input);
  }

  getCount(id: string): Observable<StockCount> {
    return this.api.item<StockCount>(`${BASE}/counts/${id}`);
  }

  updateCount(id: string, input: CountUpdate): Observable<StockCount> {
    return this.api.patch<StockCount>(`${BASE}/counts/${id}`, input);
  }

  submitCount(id: string, action: CountAction): Observable<StockCount> {
    return this.api.post<StockCount>(`${BASE}/counts/${id}/submit`, action);
  }

  approveCount(id: string, action: CountAction): Observable<StockCount> {
    return this.api.post<StockCount>(`${BASE}/counts/${id}/approve`, action);
  }

  applyCount(id: string, action: CountAction): Observable<ApplyCountResult> {
    return this.api.post<ApplyCountResult>(`${BASE}/counts/${id}/apply`, action);
  }

  cancelCount(id: string, action: CountAction): Observable<StockCount> {
    return this.api.post<StockCount>(`${BASE}/counts/${id}/cancel`, action);
  }
}
