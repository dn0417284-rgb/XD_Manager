import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ActorService } from './actor.service';

export interface PageMeta {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface ListResult<T> {
  readonly data: T[];
  readonly meta: PageMeta;
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

interface Envelope<T> {
  readonly data: T;
  readonly meta?: PageMeta;
  readonly requestId?: string;
}

/** Trích thông điệp lỗi tiếng Việt từ envelope { error: { message } } của backend. */
export function apiErrorMessage(error: unknown, fallback = 'Thao tác thất bại, vui lòng thử lại.'): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { error?: { message?: unknown } } | null;
    const message = body?.error?.message;
    if (typeof message === 'string' && message.trim().length > 0) {
      return message;
    }
    if (error.status === 0) {
      return 'Không kết nối được máy chủ. Kiểm tra API Gateway đã chạy chưa.';
    }
  }
  return fallback;
}

/**
 * Lớp gọi API dùng chung cho admin-portal: gắn header danh tính (x-actor-*),
 * bóc tách envelope { data, meta, requestId } và chuẩn hóa lỗi.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly actor = inject(ActorService);

  private headers(extra?: Record<string, string>): HttpHeaders {
    const actor = this.actor.current();
    return new HttpHeaders({
      'x-actor-id': actor.id,
      'x-actor-role': actor.role,
      ...(extra ?? {}),
    });
  }

  private params(query?: QueryParams): HttpParams {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }
    return httpParams;
  }

  list<T>(path: string, query?: QueryParams): Observable<ListResult<T>> {
    return this.http
      .get<Envelope<T[]>>(path, { headers: this.headers(), params: this.params(query) })
      .pipe(
        map((res) => {
          const data = Array.isArray(res.data) ? res.data : [];
          return {
            data,
            meta: res.meta ?? { page: 1, pageSize: data.length, total: data.length },
          };
        }),
      );
  }

  item<T>(path: string, query?: QueryParams): Observable<T> {
    return this.http
      .get<Envelope<T>>(path, { headers: this.headers(), params: this.params(query) })
      .pipe(map((res) => res.data));
  }

  /** GET trả về mảng thô (không bọc envelope), dùng cho endpoint danh mục legacy như /api/products. */
  getArray<T>(path: string, query?: QueryParams): Observable<T[]> {
    return this.http
      .get<unknown>(path, { headers: this.headers(), params: this.params(query) })
      .pipe(map((res) => (Array.isArray(res) ? (res as T[]) : [])));
  }

  post<T>(path: string, body: unknown, idempotencyKey?: string): Observable<T> {
    return this.http
      .post<Envelope<T>>(path, body, {
        headers: this.headers(idempotencyKey ? { 'idempotency-key': idempotencyKey } : undefined),
      })
      .pipe(map((res) => res.data));
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .patch<Envelope<T>>(path, body, { headers: this.headers() })
      .pipe(map((res) => res.data));
  }

  put<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .put<Envelope<T>>(path, body, { headers: this.headers() })
      .pipe(map((res) => res.data));
  }
}
