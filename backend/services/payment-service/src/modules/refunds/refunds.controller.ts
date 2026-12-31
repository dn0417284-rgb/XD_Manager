import { Body, Controller, ForbiddenException, Get, Param, Post, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { PaymentAuthGuard, type PaymentRequest } from '../../payment.auth';
import { RefundsService } from './refunds.service';
import { CreateRefundAccountDto } from './dto/create-refund-account.dto';
import { CreateRefundDto } from './dto/create-refund.dto';
import { DecideRefundDto } from './dto/decide-refund.dto';
import { ExecuteRefundDto } from './dto/execute-refund.dto';
import { MomoRefundDto } from './dto/momo-refund.dto';
@Controller() @UseGuards(PaymentAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
export class RefundsController {
  constructor(private readonly service: RefundsService) {}
  @Get('refund-accounts') accounts(@Req() req: PaymentRequest) { return this.service.accounts(req.actor); }
  @Post('refund-accounts') account(@Body() dto: CreateRefundAccountDto, @Req() req: PaymentRequest) { return this.service.addAccount(dto, req.actor); }
  @Get('refunds') list(@Req() req: PaymentRequest) { return this.service.list(req.actor); }
  @Post('refunds') create(@Body() dto: CreateRefundDto, @Req() req: PaymentRequest) { return this.service.create(dto, req.actor); }
  @Post('refunds/internal/momo') momoRefund(@Body() dto: MomoRefundDto, @Req() req: PaymentRequest) {
    if (req.actor.role !== 'INTERNAL') throw new ForbiddenException();
    return this.service.refundMomo(dto, req.actor);
  }
  @Post('refunds/:id/decision') decide(@Param('id') id: string, @Body() dto: DecideRefundDto, @Req() req: PaymentRequest) { return this.service.decide(id, dto, req.actor); }
  @Post('refunds/:id/execute') execute(@Param('id') id: string, @Body() dto: ExecuteRefundDto, @Req() req: PaymentRequest) { return this.service.execute(id, dto, req.actor); }
}
