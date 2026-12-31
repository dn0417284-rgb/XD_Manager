import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SalesAccessGuard } from '../../auth/sales-access.guard';
import { OrdersController } from './orders.controller';
import { InternalOrderEligibilityController } from './internal-order-eligibility.controller';
import { InternalOrderShippingController } from './internal-order-shipping.controller';
import { RefundsController } from './refunds.controller';
import { OrderEntity, OrderItemEntity } from './orders.entity';
import { OrderExpiryService } from './order-expiry.service';
import { OrdersService } from './orders.service';

@Module({
  imports: [TypeOrmModule.forFeature([OrderEntity, OrderItemEntity])],
  controllers: [OrdersController, InternalOrderEligibilityController, InternalOrderShippingController, RefundsController],
  providers: [OrdersService, SalesAccessGuard, OrderExpiryService],
})
export class OrdersModule {}
