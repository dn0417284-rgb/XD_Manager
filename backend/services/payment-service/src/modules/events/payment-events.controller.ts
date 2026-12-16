import { Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { PaymentAuthGuard, type PaymentRequest } from '../../payment.auth';
import { PaymentEventsService } from './payment-events.service';

@Controller('internal/payment-events')
@UseGuards(PaymentAuthGuard)
export class PaymentEventsController {
  constructor(private readonly service: PaymentEventsService) {}

  @Get()
  list(@Req() req: PaymentRequest) {
    return this.service.list(req.actor);
  }

  @Post(':id/ack')
  acknowledge(@Param('id') id: string, @Req() req: PaymentRequest) {
    return this.service.acknowledge(id, req.actor);
  }
}
