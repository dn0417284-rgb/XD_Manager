import { Body, Controller, Get, Param, Post, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { PaymentAuthGuard, type PaymentRequest } from '../../payment.auth';
import { SettlementsService } from './settlements.service';
import { CreateSettlementDto } from './dto/create-settlement.dto';
@Controller() @UseGuards(PaymentAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
export class SettlementsController {
  constructor(private readonly service: SettlementsService) {}
  @Get('payment-reconciliation') reconciliation(@Req() req: PaymentRequest) { return this.service.reconciliation(req.actor); }
  @Post('cod-settlements') create(@Body() dto: CreateSettlementDto, @Req() req: PaymentRequest) { return this.service.create(dto, req.actor); }
  @Get('internal/payment-events') events(@Req() req: PaymentRequest) { return this.service.events(req.actor); }
  @Post('internal/payment-events/:id/ack') ack(@Param('id') id: string, @Req() req: PaymentRequest) { return this.service.ack(id, req.actor); }
}
