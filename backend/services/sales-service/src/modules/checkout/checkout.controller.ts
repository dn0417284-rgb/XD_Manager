import { Body, Controller, Post } from '@nestjs/common';
import { CURRENT_CUSTOMER_ID } from '../cart/current-customer';
import { parseCreateQuote } from './checkout.dto';
import { CheckoutService } from './checkout.service';

@Controller('checkout')
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post('quotes')
  createQuote(@Body() body: unknown) {
    return this.checkout.createQuote(CURRENT_CUSTOMER_ID, parseCreateQuote(body));
  }
}
