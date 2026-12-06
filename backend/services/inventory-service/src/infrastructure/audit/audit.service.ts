import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager } from 'typeorm';
import { Repository } from 'typeorm';
import { AuditLogEntity } from '../entities/audit-log.entity';

export interface AuditEntry {
  readonly actorId: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly result: 'SUCCESS' | 'FAILURE';
  readonly correlationId?: string | null;
  readonly detail?: Record<string, unknown> | null;
}

/** Ghi nhật ký nghiệp vụ cho thao tác tiền/kho/quyền. Best-effort, không chặn luồng chính. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly repository: Repository<AuditLogEntity>,
  ) {}

  async record(entry: AuditEntry, manager?: EntityManager): Promise<void> {
    try {
      const repository = manager ? manager.getRepository(AuditLogEntity) : this.repository;
      await repository.insert({
        id: randomUUID(),
        actorId: entry.actorId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        result: entry.result,
        correlationId: entry.correlationId ?? null,
        redactedDetail: entry.detail ? JSON.stringify(entry.detail) : null,
        occurredAt: new Date(),
      });
    } catch (error) {
      this.logger.warn(
        `Không ghi được audit_logs (${entry.action}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
