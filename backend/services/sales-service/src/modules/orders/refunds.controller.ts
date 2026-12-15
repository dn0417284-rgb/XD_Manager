import { Body, Controller, Post, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { SalesAccessGuard, SalesRoles } from '../../auth/sales-access.guard';
import { OrdersService } from './orders.service';
import { MomoRefundRequestDto } from './momo-refund.dto';

@Controller('refunds')
@UseGuards(SalesAccessGuard)
@SalesRoles('OWNER')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
export class RefundsController {
  constructor(private readonly orders: OrdersService) {}

  @Post('momo')
  refundMomo(@Body() dto: MomoRefundRequestDto) {
    return this.orders.refundMomo(dto);
  }
}
