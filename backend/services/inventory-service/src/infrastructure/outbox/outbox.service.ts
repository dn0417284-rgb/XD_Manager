import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { OutboxMessageEntity } from '../entities/outbox-message.entity';

export interface EnqueueOutboxInput {
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly eventType: string;
  readonly targetService: string;
  readonly targetPath: string;
  readonly payload: Record<string, unknown>;
  readonly now?: Date;
}

/** Ghi outbox; luôn dùng chung transaction với dữ liệu nghiệp vụ (manager). */
@Injectable()
export class OutboxService {
  async enqueue(manager: EntityManager, input: EnqueueOutboxInput): Promise<string> {
    const now = input.now ?? new Date();
    const id = randomUUID();
    await manager.getRepository(OutboxMessageEntity).insert({
      id,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      eventType: input.eventType,
      targetService: input.targetService,
      targetPath: input.targetPath,
      payload: input.payload,
      status: 'PENDING',
      attemptCount: 0,
      nextAttemptAt: now,
      leaseUntil: null,
      lastError: null,
      deliveredAt: null,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  }
}
