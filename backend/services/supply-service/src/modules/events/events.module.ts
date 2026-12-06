import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InboxMessageEntity } from '../../infrastructure/entities/inbox-message.entity';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { ReceiptEntity } from '../receipts/receipts.entity';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([InboxMessageEntity, ReceiptEntity]),
    InfrastructureModule,
  ],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
