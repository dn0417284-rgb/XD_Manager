import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';

export interface CatalogProduct {
  id: string;
  sku: string | null;
  name: string;
  unit: string | null;
  listPrice: string;
  salePrice: string;
  quantityStep: string | null;
  sellable: boolean;
}

/**
 * GIẢ ĐỊNH tên trường salePrice, quantityStep, status của catalog-service.
 * Đối chiếu với hợp đồng thật (docs/08) và chỉ cần sửa trong file này.
 */
function toProduct(raw: any): CatalogProduct {
  const listPrice = String(Math.round(Number(raw.price)));
  return {
    id: raw.id,
    sku: raw.sku ?? null,
    name: raw.name,
    unit: raw.unit ?? null,
    listPrice,
    salePrice: raw.salePrice == null ? listPrice : String(Math.round(Number(raw.salePrice))),
    quantityStep: raw.quantityStep == null ? null : String(raw.quantityStep),
    sellable: raw.status === undefined || raw.status === 'ACTIVE',
  };
}

/** Trả null khi catalog lỗi. */
export async function fetchCatalogProducts(): Promise<CatalogProduct[] | null> {
  try {
    const response = await serviceFetch(new URL('/products', serviceOrigin('catalog', 3002)));
    if (!response.ok) return null;
    return ((await response.json()) as unknown[]).map(toProduct);
  } catch {
    return null;
  }
}
