import { BadRequestException } from '@nestjs/common';

export interface CreateReturnDto {
  orderId: string;
  customerId: string;
  conversationId: string;
  reason: string;
  evidenceKeys: string[];
  items: { orderItemId: string; quantity: number }[];
}

export interface DecideReturnDto {
  actorId: string;
  decision: 'APPROVE' | 'REJECT';
  reason?: string;
  items?: { orderItemId: string; approvedQuantity: number }[];
}

export interface InspectReturnDto {
  actorId: string;
  items: { orderItemId: string; acceptedQuantity: number }[];
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('Dữ liệu gửi lên không hợp lệ.');
  }
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, field: string, max = 255): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new BadRequestException(`${field} không hợp lệ.`);
  }
  return value.trim();
}

function parseQuantities(
  values: unknown,
  quantityField: 'quantity' | 'approvedQuantity' | 'acceptedQuantity',
): { orderItemId: string; quantity: number }[] {
  if (!Array.isArray(values) || values.length < 1 || values.length > 50) {
    throw new BadRequestException('Danh sách sản phẩm phải có từ 1 đến 50 phần tử.');
  }
  const seen = new Set<string>();
  return values.map((value) => {
    const item = record(value);
    const orderItemId = requiredString(item.orderItemId, 'orderItemId', 36);
    const quantity = item[quantityField];
    if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 ||
        !Number.isInteger(quantity * 1000) || seen.has(orderItemId)) {
      throw new BadRequestException('Số lượng phải lớn hơn 0, tối đa 3 chữ số thập phân; mỗi sản phẩm chỉ xuất hiện một lần.');
    }
    seen.add(orderItemId);
    return { orderItemId, quantity };
  });
}

export function parseCreateReturn(body: unknown): CreateReturnDto {
  const input = record(body);
  const evidence = input.evidenceKeys ?? [];
  if (!Array.isArray(evidence) || evidence.length > 10 ||
      evidence.some((v) => typeof v !== 'string' || !v.trim() || v.length > 500)) {
    throw new BadRequestException('evidenceKeys không hợp lệ.');
  }
  return {
    orderId: requiredString(input.orderId, 'orderId', 36),
    customerId: requiredString(input.customerId, 'customerId', 36),
    conversationId: requiredString(input.conversationId, 'conversationId', 36),
    reason: requiredString(input.reason, 'reason', 5000),
    evidenceKeys: evidence as string[],
    items: parseQuantities(input.items, 'quantity'),
  };
}

export function parseDecideReturn(body: unknown): DecideReturnDto {
  const input = record(body);
  if (input.decision !== 'APPROVE' && input.decision !== 'REJECT') {
    throw new BadRequestException('decision phải là APPROVE hoặc REJECT.');
  }
  let items: { orderItemId: string; approvedQuantity: number }[] | undefined;
  if (input.items !== undefined) {
    items = parseQuantities(input.items, 'approvedQuantity')
      .map(({ orderItemId, quantity }) => ({ orderItemId, approvedQuantity: quantity }));
  }
  return {
    actorId: requiredString(input.actorId, 'actorId', 36),
    decision: input.decision,
    reason: input.reason === undefined ? undefined : requiredString(input.reason, 'reason', 2000),
    items,
  };
}

export function parseInspectReturn(body: unknown): InspectReturnDto {
  const input = record(body);
  return {
    actorId: requiredString(input.actorId, 'actorId', 36),
    items: parseQuantities(input.items, 'acceptedQuantity')
      .map(({ orderItemId, quantity }) => ({ orderItemId, acceptedQuantity: quantity })),
  };
}
