import { BadRequestException, Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { SalesAccessGuard, SalesRoles } from '../../auth/sales-access.guard';
import { parseShippingStatusUpdate } from './orders.dto';
import { OrdersService } from './orders.service';

@Controller('internal/v1/orders')
@UseGuards(SalesAccessGuard)
@SalesRoles('INTERNAL')
export class InternalOrderShippingController {
  constructor(private readonly orders: OrdersService) {}

  @Post(':orderId/shipping-status')
  syncShippingStatus(@Param('orderId') orderId: string, @Body() body: unknown) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    return this.orders.syncShippingStatus(orderId, parseShippingStatusUpdate(body));
  }
}
