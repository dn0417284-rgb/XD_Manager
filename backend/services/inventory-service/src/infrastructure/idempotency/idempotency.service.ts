import { createHash, randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BusinessException, ErrorCodes } from '../../common/api-error';
import { isDuplicateEntryError } from '../../common/duplicate-error';
import { IdempotencyKeyEntity } from '../entities/idempotency-key.entity';

export interface IdempotencyContext {
  readonly actorId: string;
  readonly route: string;
  readonly key?: string | null;
  readonly requestBody?: unknown;
  readonly ttlSeconds?: number;
}

const DEFAULT_TTL_SECONDS = 24 * 60 * 60;

/**
 * Idempotency scope (actor_id, route, key). Gửi lại cùng key/payload trả cùng
 * kết quả; khác payload trả 409 IDEMPOTENCY_CONFLICT; đang xử lý trả OPERATION_PENDING.
 */
@Injectable()
export class IdempotencyService {
  constructor(
    @InjectRepository(IdempotencyKeyEntity)
    private readonly repository: Repository<IdempotencyKeyEntity>,
  ) {}

  async execute<T>(context: IdempotencyContext, action: () => Promise<T>): Promise<T> {
    const key = context.key?.trim();
    if (!key) {
      return action();
    }

    const actorId = context.actorId;
    const route = context.route;
    const requestHash = this.hash(context.requestBody ?? null);

    const existing = await this.repository.findOne({ where: { actorId, route, key } });
    if (existing) {
      return this.resolve<T>(existing, requestHash);
    }

    const now = new Date();
    try {
      await this.repository.insert({
        id: randomUUID(),
        actorId,
        route,
        key,
        requestHash,
        state: 'IN_PROGRESS',
        expiresAt: new Date(
          now.getTime() + (context.ttlSeconds ?? DEFAULT_TTL_SECONDS) * 1000,
        ),
        createdAt: now,
        updatedAt: now,
      });
    } catch (error) {
      if (!isDuplicateEntryError(error)) {
        throw error;
      }
      const concurrent = await this.repository.findOne({ where: { actorId, route, key } });
      if (concurrent) {
        return this.resolve<T>(concurrent, requestHash);
      }
      throw error;
    }

    const result = await action();
    await this.repository.update(
      { actorId, route, key },
      { state: 'COMPLETED', responseBody: JSON.stringify(result ?? null), updatedAt: new Date() },
    );
    return result;
  }

  private resolve<T>(entity: IdempotencyKeyEntity, requestHash: string): T {
    if (entity.requestHash !== requestHash) {
      throw new BusinessException(
        ErrorCodes.IDEMPOTENCY_CONFLICT,
        'Khóa idempotency đã được dùng với dữ liệu khác.',
        HttpStatus.CONFLICT,
      );
    }
    if (entity.state === 'COMPLETED' && entity.responseBody) {
      return JSON.parse(entity.responseBody) as T;
    }
    throw new BusinessException(
      ErrorCodes.OPERATION_PENDING,
      'Yêu cầu trước đó với cùng khóa đang xử lý, vui lòng thử lại sau.',
      HttpStatus.CONFLICT,
      true,
    );
  }

  private hash(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value) ?? 'null').digest('hex');
  }
}
