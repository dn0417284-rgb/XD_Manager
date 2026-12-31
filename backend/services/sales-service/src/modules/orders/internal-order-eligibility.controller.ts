import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { SalesAccessGuard, SalesRoles } from '../../auth/sales-access.guard';
import { OrdersService } from './orders.service';

@Controller('internal/v1/customers')
@UseGuards(SalesAccessGuard)
@SalesRoles('INTERNAL')
export class InternalOrderEligibilityController {
  constructor(private readonly orders: OrdersService) {}

  @Get(':userId/products/:productId/review-eligibility')
  canReview(@Param('userId') userId: string, @Param('productId') productId: string) {
    return this.orders.canReviewProduct(userId, productId);
  }
}
