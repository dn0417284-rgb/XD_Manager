import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrderEntity } from '../orders/orders.entity';
import { OrderItemEntity } from '../orders/order-item.entity';
import { OrderStatusHistoryEntity } from '../orders/order-status-history.entity';
import { ReturnDecisionEntity } from './return-decision.entity';
import { ReturnRequestEntity } from './return-request.entity';
import { ReturnRequestItemEntity } from './return-request-item.entity';
import { ReturnsController } from './returns.controller';
import { ReturnsService } from './returns.service';

@Module({
  imports: [TypeOrmModule.forFeature([
    ReturnRequestEntity,
    ReturnRequestItemEntity,
    ReturnDecisionEntity,
    OrderEntity,
    OrderItemEntity,
    OrderStatusHistoryEntity,
  ])],
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}
