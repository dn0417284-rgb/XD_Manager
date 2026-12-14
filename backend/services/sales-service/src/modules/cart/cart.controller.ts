import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { parsePutCartItem } from './cart.dto';
import { CartService } from './cart.service';
import { CURRENT_CUSTOMER_ID } from './current-customer';

@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get()
  get() {
    return this.cart.get(CURRENT_CUSTOMER_ID);
  }

  @Put('items/:productId')
  put(@Param('productId') productId: string, @Body() body: unknown) {
    return this.cart.putItem(CURRENT_CUSTOMER_ID, productId, parsePutCartItem(body));
  }

  @Delete('items/:productId')
  remove(@Param('productId') productId: string) {
    return this.cart.removeItem(CURRENT_CUSTOMER_ID, productId);
  }
}
