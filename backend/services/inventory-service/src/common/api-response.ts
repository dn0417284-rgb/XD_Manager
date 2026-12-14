export interface PageMeta {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface ListResponse<T> {
  readonly data: T[];
  readonly meta: PageMeta;
}

export interface ItemResponse<T> {
  readonly data: T;
}

export function listResponse<T>(data: T[], meta: PageMeta): ListResponse<T> {
  return { data, meta };
}

export function itemResponse<T>(data: T): ItemResponse<T> {
  return { data };
}

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;

export function normalizePagination(
  page?: number,
  pageSize?: number,
): { page: number; pageSize: number; skip: number } {
  const safePage =
    Number.isFinite(page) && (page as number) > 0
      ? Math.floor(page as number)
      : 1;
  const requestedSize =
    Number.isFinite(pageSize) && (pageSize as number) > 0
      ? Math.floor(pageSize as number)
      : DEFAULT_PAGE_SIZE;
  const safeSize = Math.min(requestedSize, MAX_PAGE_SIZE);
  return {
    page: safePage,
    pageSize: safeSize,
    skip: (safePage - 1) * safeSize,
  };
}
