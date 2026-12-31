import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLogEntity } from './entities/audit-log.entity';
import { IdempotencyKeyEntity } from './entities/idempotency-key.entity';
import { InboxMessageEntity } from './entities/inbox-message.entity';
import { OutboxMessageEntity } from './entities/outbox-message.entity';
import { AuditService } from './audit/audit.service';
import { IdempotencyService } from './idempotency/idempotency.service';
import { OutboxDispatcherService } from './outbox/outbox-dispatcher.service';
import { OutboxService } from './outbox/outbox.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OutboxMessageEntity,
      InboxMessageEntity,
      IdempotencyKeyEntity,
      AuditLogEntity,
    ]),
  ],
  providers: [OutboxService, OutboxDispatcherService, AuditService, IdempotencyService],
  exports: [OutboxService, AuditService, IdempotencyService],
})
export class InfrastructureModule {}
