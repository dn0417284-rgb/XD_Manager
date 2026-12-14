import { BadRequestException } from '@nestjs/common';
import { INBOUND_EVENT_TYPES } from './workflow.rules';

/**
 * GIẢ ĐỊNH về dạng sự kiện (đối chiếu với payment/shipping-service):
 * { eventId, source, type, data: { orderId, amount?, deliveredAt? } }
 */
export interface InboundEvent {
  eventId: string;
  source: string;
  type: (typeof INBOUND_EVENT_TYPES)[number];
  orderId: string;
  amount: string | null;
  deliveredAt: Date | null;
}

const fail = (message: string): never => { throw new BadRequestException(message); };

export function parseInboundEvent(body: unknown): InboundEvent {
  const input = (body ?? {}) as Record<string, any>;
  const data = (input.data ?? {}) as Record<string, any>;

  if (typeof input.eventId !== 'string' || !/^[A-Za-z0-9_-]{1,36}$/.test(input.eventId)) fail('eventId không hợp lệ.');
  if (typeof input.source !== 'string' || !/^[a-z0-9_-]{1,50}$/.test(input.source)) fail('source không hợp lệ.');
  if (!(INBOUND_EVENT_TYPES as readonly string[]).includes(input.type)) fail('type không được hỗ trợ.');
  if (typeof data.orderId !== 'string' || !/^[A-Za-z0-9_-]{1,36}$/.test(data.orderId)) fail('data.orderId không hợp lệ.');

  let amount: string | null = null;
  if (data.amount !== undefined && data.amount !== null) {
    const text = typeof data.amount === 'number' && Number.isSafeInteger(data.amount) ? String(data.amount) : data.amount;
    if (typeof text !== 'string' || !/^[1-9]\d{0,17}$/.test(text)) fail('data.amount phải là số tiền nguyên dương.');
    amount = text;
  }

  let deliveredAt: Date | null = null;
  if (data.deliveredAt !== undefined && data.deliveredAt !== null) {
    // Bắt buộc có múi giờ để không lệch 7 tiếng.
    if (typeof data.deliveredAt !== 'string' || !/(Z|[+-]\d\d:\d\d)$/.test(data.deliveredAt)
      || Number.isNaN(Date.parse(data.deliveredAt))) fail('data.deliveredAt phải là ISO 8601 có múi giờ.');
    deliveredAt = new Date(data.deliveredAt);
  }

  return { eventId: input.eventId, source: input.source, type: input.type, orderId: data.orderId, amount, deliveredAt };
}
