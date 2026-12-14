import { Module } from '@nestjs/common';
import { CouponsModule } from '../coupons/coupons.module';
import { DeadlineMonitorWorker } from './deadline-monitor.worker';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { InternalTokenGuard } from './internal-token.guard';
import { OrderActions } from './order-actions';
import { OutboxRelayWorker } from './outbox-relay.worker';

/** Worker chỉ chạy khi WORKFLOWS_ENABLED=true. Endpoint sự kiện luôn có, nhưng cần INTERNAL_SERVICE_TOKEN. */
@Module({
  imports: [CouponsModule],
  controllers: [EventsController],
  providers: [OrderActions, OutboxRelayWorker, DeadlineMonitorWorker, EventsService, InternalTokenGuard],
  exports: [OutboxRelayWorker, DeadlineMonitorWorker],
})
export class WorkflowsModule {}
