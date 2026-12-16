import { Module } from '@nestjs/common';
import { PaymentEventsController } from './payment-events.controller';
import { PaymentEventsRepository } from './payment-events.repository';
import { PaymentEventsService } from './payment-events.service';

@Module({
  controllers: [PaymentEventsController],
  providers: [PaymentEventsRepository, PaymentEventsService],
})
export class EventsModule {}
