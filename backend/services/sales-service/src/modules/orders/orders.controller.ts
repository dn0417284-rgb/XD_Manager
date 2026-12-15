import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { SalesAccessGuard, SalesRoles, type SalesAuthenticatedRequest } from '../../auth/sales-access.guard';
import { parseCreateOrder, parseUpdateOrderStatus } from './orders.dto';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get('me')
  @UseGuards(SalesAccessGuard)
  @SalesRoles('CUSTOMER')
  listMine(@Req() request: SalesAuthenticatedRequest) {
    return this.orders.listMine(request.gatewayIdentity!.userId);
  }

  @Get()
  @UseGuards(SalesAccessGuard)
  @SalesRoles('OWNER', 'WAREHOUSE', 'INTERNAL')
  list() {
    return this.orders.list();
  }

  @Get(':id')
  @UseGuards(SalesAccessGuard)
  @SalesRoles('CUSTOMER', 'OWNER', 'WAREHOUSE')
  find(@Param('id') id: string, @Req() request: SalesAuthenticatedRequest) {
    const identity = request.gatewayIdentity!;
    const canReadAll = identity.roles.some((role) => role === 'OWNER' || role === 'WAREHOUSE');
    return this.orders.find(id, identity.userId, canReadAll);
  }

  @Get(':id/payment')
  @UseGuards(SalesAccessGuard)
  @SalesRoles('CUSTOMER')
  payment(@Param('id') id: string, @Req() request: SalesAuthenticatedRequest) {
    return this.orders.paymentForOrder(id, request.gatewayIdentity!.userId);
  }

  @Post(':id/payment/retry')
  @UseGuards(SalesAccessGuard)
  @SalesRoles('CUSTOMER')
  retryPayment(@Param('id') id: string, @Req() request: SalesAuthenticatedRequest) {
    return this.orders.retryPayment(id, request.gatewayIdentity!.userId);
  }

  @Post()
  @UseGuards(SalesAccessGuard)
  @SalesRoles('CUSTOMER')
  create(@Body() body: unknown, @Req() request: SalesAuthenticatedRequest) {
    return this.orders.create(parseCreateOrder(body), request.gatewayIdentity!.userId);
  }

  @Post(':id/cancel')
  @UseGuards(SalesAccessGuard)
  @SalesRoles('CUSTOMER')
  cancel(@Param('id') id: string, @Req() request: SalesAuthenticatedRequest) {
    return this.orders.cancelByCustomer(id, request.gatewayIdentity!.userId);
  }

  @Patch(':id/status')
  @UseGuards(SalesAccessGuard)
  @SalesRoles('OWNER')
  updateStatus(@Param('id') id: string, @Body() body: unknown) {
    return this.orders.updateStatus(id, parseUpdateOrderStatus(body).status);
  }
}
