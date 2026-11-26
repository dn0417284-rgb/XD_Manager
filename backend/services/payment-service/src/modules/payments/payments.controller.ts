import { Body, Controller, Get, Param, Post, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { PaymentAuthGuard, type PaymentRequest } from '../../payment.auth';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { CancelPaymentDto } from './dto/cancel-payment.dto';
import { PaymentResponseDto } from './dto/payment-response.dto';
import { PaymentDetailResponseDto } from './dto/payment-detail-response.dto';
@Controller('payments')
@UseGuards(PaymentAuthGuard)
@UsePipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
export class PaymentsController {
  constructor(private readonly service: PaymentsService) {}
  @Get()
  async list(@Req() req: PaymentRequest): Promise<PaymentResponseDto[]> {
    return (await this.service.list(req.actor)).map(PaymentResponseDto.from);
  }
  @Get(':id')
  async detail(@Param('id') id: string, @Req() req: PaymentRequest): Promise<PaymentDetailResponseDto> {
    return PaymentDetailResponseDto.fromDetail(await this.service.detail(id, req.actor));
  }
  @Post()
  async create(@Body() dto: CreatePaymentDto, @Req() req: PaymentRequest): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(await this.service.create(dto, req.actor));
  }
  @Post(':id/cancel')
  async cancel(@Param('id') id: string, @Body() dto: CancelPaymentDto, @Req() req: PaymentRequest): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(await this.service.close(id, dto, req.actor));
  }
}
