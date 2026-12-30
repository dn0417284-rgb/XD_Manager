import { Body, Controller, Post, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { SalesAccessGuard, SalesRoles } from '../../auth/sales-access.guard';
import { OrdersService } from './orders.service';

class ManualRefundRequestDto {
  @IsUUID() orderId!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) reference!: string;
}

@Controller('refunds')
@UseGuards(SalesAccessGuard)
@SalesRoles('OWNER')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
export class RefundsController {
  constructor(private readonly orders: OrdersService) {}

  @Post('manual')
  refundManually(@Body() dto: ManualRefundRequestDto) {
    return this.orders.refundManually(dto);
  }
}
