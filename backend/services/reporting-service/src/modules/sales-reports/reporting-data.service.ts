import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { signGatewayIdentity } from '../../../../../shared/gateway-assertion';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';

type AnyRow = Record<string, any>;

@Injectable()
export class ReportingDataService {
  private async json(url: URL, headers: Record<string, string>): Promise<any> {
    const response = await serviceFetch(url, { headers });
    if (!response.ok) throw new BadGatewayException(`Nguồn báo cáo trả HTTP ${response.status}.`);
    try { return await response.json(); } catch { throw new BadGatewayException('Nguồn báo cáo trả dữ liệu không hợp lệ.'); }
  }

  private async all(path: string, service: string, port: number): Promise<AnyRow[]> {
    const internal = process.env.INTERNAL_SHARED_SECRET;
    if (!internal || internal.length < 32) {
      throw new BadGatewayException('Reporting chưa cấu hình đủ thông tin xác thực nội bộ.');
    }
    const headers: Record<string, string> = service === 'sales' || service === 'payment'
      ? { 'x-internal-secret': internal }
      : { 'x-gateway-assertion': signGatewayIdentity({ userId: 'reporting-service', sessionId: 'reporting-read', roles: ['OWNER'] }) };
    const url = new URL(path, serviceOrigin(service, port));
    const payload = await this.json(url, headers);
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) {
      const rows = [...payload.data];
      const total = Number(payload.meta?.total);
      const pageSize = Number(payload.meta?.pageSize) || rows.length;
      if (Number.isFinite(total) && pageSize > 0 && rows.length < total) {
        const pages = Math.ceil(total / pageSize);
        for (let page = 2; page <= pages; page++) {
          url.searchParams.set('page', String(page));
          const next = await this.json(url, headers);
          if (!Array.isArray(next?.data)) throw new BadGatewayException(`Nguồn ${service} trả trang dữ liệu không hợp lệ.`);
          rows.push(...next.data);
        }
      }
      return rows;
    }
    throw new BadGatewayException(`Nguồn ${service} trả danh sách không hợp lệ.`);
  }

  private within(row: AnyRow, from?: string, to?: string): boolean {
    this.validateRange(from, to);
    const raw = row.createdAt ?? row.occurredAt ?? row.confirmedAt ?? row.updatedAt;
    const time = raw ? Date.parse(raw) : NaN;
    return (!from || time >= Date.parse(from)) && (!to || time < Date.parse(to));
  }

  private validateRange(from?: string, to?: string): void {
    const start = from ? Date.parse(from) : undefined;
    const end = to ? Date.parse(to) : undefined;
    if ((start !== undefined && !Number.isFinite(start)) || (end !== undefined && !Number.isFinite(end)) || (start !== undefined && end !== undefined && start >= end)) {
      throw new BadRequestException('Khoảng thời gian không hợp lệ; from phải nhỏ hơn to.');
    }
  }

  async orders(from?: string, to?: string) {
    const rows = (await this.all('/orders', 'sales', 3004)).filter(row => this.within(row, from, to));
    const byStatus: Record<string, number> = {};
    const byPaymentMethod: Record<string, number> = {};
    const products = new Map<string, { productId: string; name: string; quantity: number; revenue: number }>();
    for (const order of rows) {
      byStatus[order.status] = (byStatus[order.status] ?? 0) + 1;
      const method = order.paymentMethod ?? 'UNKNOWN';
      byPaymentMethod[method] = (byPaymentMethod[method] ?? 0) + 1;
      if (order.status !== 'COMPLETED') continue;
      for (const item of order.items ?? []) {
        const current = products.get(item.productId) ?? { productId: item.productId, name: item.name, quantity: 0, revenue: 0 };
        current.quantity += Number(item.quantity) || 0;
        current.revenue += (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
        products.set(item.productId, current);
      }
    }
    return { total: rows.length, byStatus, byPaymentMethod, products: [...products.values()].sort((a, b) => b.quantity - a.quantity) };
  }

  async revenue(from?: string, to?: string, groupBy: 'day' | 'month' = 'day') {
    const rows = (await this.all('/orders', 'sales', 3004)).filter(row => this.within(row, from, to));
    const buckets = new Map<string, { period: string; orderCount: number; cancelledCount: number; refundedCount: number; successfulCount: number; revenue: number }>();
    for (const order of rows) {
      const created = String(order.createdAt ?? '');
      const period = (groupBy === 'month' ? created.slice(0, 7) : created.slice(0, 10)) || 'unknown';
      const bucket = buckets.get(period) ?? { period, orderCount: 0, cancelledCount: 0, refundedCount: 0, successfulCount: 0, revenue: 0 };
      bucket.orderCount++;
      if (order.status === 'CANCELLED') bucket.cancelledCount++;
      if (order.status === 'REFUNDED') bucket.refundedCount++;
      if (order.status === 'COMPLETED') { bucket.successfulCount++; bucket.revenue += Number(order.total) || 0; }
      buckets.set(period, bucket);
    }
    return [...buckets.values()].sort((a, b) => a.period.localeCompare(b.period));
  }

  private async productNames(): Promise<Map<string, string>> {
    const products = await this.all('/products', 'catalog', 3002);
    const names = new Map<string, string>();
    for (const product of products) names.set(String(product.id), String(product.name));
    return names;
  }

  async inventory(from?: string, to?: string) {
    const query = `page=1&pageSize=100${from ? `&from=${encodeURIComponent(from)}` : ''}${to ? `&to=${encodeURIComponent(to)}` : ''}`;
    const [balances, movements, allMovements, names] = await Promise.all([
      this.all('/api/v1/inventory/balances?page=1&pageSize=100', 'inventory', 3003),
      this.all(`/api/v1/inventory/movements?${query}`, 'inventory', 3003),
      this.all('/api/v1/inventory/movements?page=1&pageSize=100', 'inventory', 3003),
      this.productNames(),
    ]);
    const byMovementType: Record<string, { count: number; onHandDelta: number }> = {};
    for (const movement of movements) {
      const bucket = byMovementType[movement.movementType] ?? { count: 0, onHandDelta: 0 };
      bucket.count++;
      bucket.onHandDelta += Number(movement.onHandDelta) || 0;
      byMovementType[movement.movementType] = bucket;
    }
    const lastOut = new Map<string, string>();
    for (const movement of allMovements) {
      if ((Number(movement.onHandDelta) || 0) >= 0) continue;
      const productId = String(movement.productId);
      const at = String(movement.occurredAt ?? '');
      const current = lastOut.get(productId);
      if (at && (!current || at > current)) lastOut.set(productId, at);
    }
    const now = Date.now();
    const enrichedBalances: AnyRow[] = balances.map((row) => ({
      ...row,
      name: names.get(String(row.productId)) ?? String(row.productId),
    }));
    const staleProducts = enrichedBalances
      .filter((row) => (Number(row.available) || 0) > 0)
      .map((row) => {
        const last = lastOut.get(String(row.productId)) ?? null;
        const daysSinceLastOut = last ? Math.floor((now - Date.parse(last)) / 86_400_000) : null;
        return {
          productId: row.productId,
          name: row.name,
          available: row.available,
          lastOutAt: last,
          daysSinceLastOut,
          stale: daysSinceLastOut === null || daysSinceLastOut >= 30,
        };
      })
      .filter((row) => row.stale)
      .sort((a, b) => (b.daysSinceLastOut ?? 9999) - (a.daysSinceLastOut ?? 9999));
    return { itemCount: balances.length, lowStock: balances.filter(row => row.lowStock).length, byMovementType, balances: enrichedBalances, movements, staleProducts };
  }

  async customers(from?: string, to?: string) {
    const rows = (await this.all('/orders', 'sales', 3004)).filter(row => this.within(row, from, to));
    const grouped = new Map<string, { userId: string; orderCount: number; completedCount: number; totalSpent: number; lastOrderAt: string | null; recentOrders: { id: string; status: string; total: number; createdAt: string }[] }>();
    for (const order of rows) {
      const userId = typeof order.userId === 'string' && order.userId ? order.userId : null;
      if (!userId) continue;
      const row = grouped.get(userId) ?? { userId, orderCount: 0, completedCount: 0, totalSpent: 0, lastOrderAt: null, recentOrders: [] };
      row.orderCount++;
      if (order.status === 'COMPLETED') {
        row.completedCount++;
        row.totalSpent += Number(order.total) || 0;
      }
      const createdAt = String(order.createdAt ?? '');
      if (createdAt && (!row.lastOrderAt || createdAt > row.lastOrderAt)) row.lastOrderAt = createdAt;
      row.recentOrders.push({ id: order.id, status: order.status, total: Number(order.total) || 0, createdAt });
      grouped.set(userId, row);
    }
    return [...grouped.values()]
      .map((row) => ({ ...row, recentOrders: row.recentOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 10) }))
      .sort((a, b) => b.totalSpent - a.totalSpent);
  }

  async restockRecommendations(from?: string, to?: string) {
    const [balances, names, sales, demands] = await Promise.all([
      this.all('/api/v1/inventory/balances?page=1&pageSize=100', 'inventory', 3003),
      this.productNames(),
      this.orders(from, to),
      this.all('/product-demands?limit=100', 'catalog', 3002),
    ]);
    const soldByProduct = new Map(sales.products.map((item) => [String(item.productId), item]));
    const lowStock = balances
      .map((row) => {
        const minStock = Number(row.minStock) || 0;
        const available = Number(row.available) || 0;
        return { row, minStock, available };
      })
      .filter(({ minStock, available }) => minStock > 0 && available <= minStock * 1.2)
      .map(({ row, minStock, available }) => {
        const sold = soldByProduct.get(String(row.productId));
        const severity = available <= 0 ? 'OUT' : available <= minStock ? 'LOW' : 'NEAR';
        return {
          productId: row.productId,
          name: names.get(String(row.productId)) ?? String(row.productId),
          onHand: row.onHand,
          reserved: row.reserved,
          available: row.available,
          minStock: row.minStock,
          soldQuantity: sold?.quantity ?? 0,
          severity,
          suggestedQuantity: Math.max(1, Math.ceil(minStock * 2 - available)),
        };
      })
      .sort((a, b) => {
        const rank = { OUT: 0, LOW: 1, NEAR: 2 } as Record<string, number>;
        return (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3) || b.soldQuantity - a.soldQuantity;
      });
    const demanded = (demands ?? []).map((row) => ({
      keyword: String(row.keyword),
      searchCount: Number(row.searchCount) || 0,
      lastRequestedAt: String(row.lastRequestedAt ?? ''),
    }));
    return { generatedAt: new Date().toISOString(), lowStock, demanded };
  }

  async payments(from?: string, to?: string) {
    const rows = (await this.all('/payments', 'payment', 3009)).filter(row => this.within(row, from, to));
    const byStatus: Record<string, number> = {};
    const byMethod: Record<string, number> = {};
    for (const row of rows) { byStatus[row.status] = (byStatus[row.status] ?? 0) + 1; byMethod[row.method] = (byMethod[row.method] ?? 0) + 1; }
    const amountByStatus: Record<string, number> = {};
    for (const row of rows) amountByStatus[row.status] = (amountByStatus[row.status] ?? 0) + (Number(row.amount) || 0);
    return { total: rows.length, byStatus, byMethod, amountByStatus, momoReconciliation: { momoPayments: rows.filter(row => row.method === 'MOMO').length, paid: rows.filter(row => row.method === 'MOMO' && row.status === 'PAID').length, refunded: rows.filter(row => row.method === 'MOMO' && row.status === 'REFUNDED').length, unresolved: rows.filter(row => row.method === 'MOMO' && row.status === 'PENDING').length } };
  }

  async receipts(from?: string, to?: string) {
    const rows = (await this.all('/api/v1/receipts?page=1&pageSize=100', 'supply', 3006)).filter(row => this.within(row, from, to));
    const confirmed = rows.filter(row => row.status === 'CONFIRMED');
    const value = (receipt: AnyRow) => (receipt.items ?? []).reduce((sum: number, item: AnyRow) => sum + (Number(item.acceptedQty ?? item.plannedQty) || 0) * (Number(item.unitCost) || 0), 0);
    return { receiptCount: rows.length, confirmedCount: confirmed.length, confirmedValue: confirmed.reduce((sum, receipt) => sum + value(receipt), 0), receipts: rows };
  }

  async suppliers(from?: string, to?: string) {
    const receipts = (await this.all('/api/v1/receipts?page=1&pageSize=100', 'supply', 3006)).filter(row => this.within(row, from, to));
    const grouped = new Map<string, { supplierId: string; supplierName: string; receiptCount: number; confirmedValue: number }>();
    for (const receipt of receipts) {
      const row = grouped.get(receipt.supplierId) ?? { supplierId: receipt.supplierId, supplierName: receipt.supplierName, receiptCount: 0, confirmedValue: 0 };
      row.receiptCount++;
      if (receipt.status === 'CONFIRMED') row.confirmedValue += (receipt.items ?? []).reduce((sum: number, item: AnyRow) => sum + (Number(item.acceptedQty ?? item.plannedQty) || 0) * (Number(item.unitCost) || 0), 0);
      grouped.set(receipt.supplierId, row);
    }
    return [...grouped.values()].sort((a, b) => b.confirmedValue - a.confirmedValue);
  }

  async products(from?: string, to?: string) {
    const report = await this.orders(from, to);
    return report.products;
  }
}
