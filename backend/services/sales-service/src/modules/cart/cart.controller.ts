import { Body, Controller, Delete, Get, Param, Put, Req, UseGuards } from '@nestjs/common';
import { SalesAccessGuard, SalesRoles, type SalesAuthenticatedRequest } from '../../auth/sales-access.guard';
import { parseCartProductId, parseSetCartItem } from './cart.dto';
import { CartService } from './cart.service';

@Controller('cart')
@UseGuards(SalesAccessGuard)
@SalesRoles('CUSTOMER')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  list(@Req() request: SalesAuthenticatedRequest) {
    return this.cart.list(request.gatewayIdentity!.userId);
  }

  @Put('items/:productId')
  setItem(@Param('productId') id: string, @Body() body: unknown, @Req() request: SalesAuthenticatedRequest) {
    return this.cart.setItem(request.gatewayIdentity!.userId, parseCartProductId(id), parseSetCartItem(body).quantity);
  }

  @Delete('items/:productId')
  removeItem(@Param('productId') id: string, @Req() request: SalesAuthenticatedRequest) {
    return this.cart.removeItem(request.gatewayIdentity!.userId, parseCartProductId(id));
  }

  @Delete()
  clear(@Req() request: SalesAuthenticatedRequest) {
    return this.cart.clear(request.gatewayIdentity!.userId);
  }
}
