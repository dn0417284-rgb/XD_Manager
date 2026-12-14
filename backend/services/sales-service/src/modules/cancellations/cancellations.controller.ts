import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { CURRENT_CUSTOMER_ID } from '../cart/current-customer';
import { OwnerGuard } from '../coupons/owner.guard';
import { parseCreateCancellation, parseDecision } from './cancellations.dto';
import { CancellationsService } from './cancellations.service';

type OwnerRequest = { user: { id: string } };

@Controller()
export class CancellationsController {
  constructor(private readonly cancellations: CancellationsService) {}

  @Post('orders/:id/cancellation-requests')
  request(@Param('id') orderId: string, @Body() body: unknown) {
    return this.cancellations.request(CURRENT_CUSTOMER_ID, orderId, parseCreateCancellation(body));
  }

  @Post('management/cancellation-requests/:id/approve')
  @UseGuards(OwnerGuard)
  approve(@Param('id') id: string, @Body() body: unknown, @Req() req: OwnerRequest) {
    return this.cancellations.approve(req.user.id, id, parseDecision(body, false));
  }

  @Post('management/cancellation-requests/:id/reject')
  @UseGuards(OwnerGuard)
  reject(@Param('id') id: string, @Body() body: unknown, @Req() req: OwnerRequest) {
    return this.cancellations.reject(req.user.id, id, parseDecision(body, true));
  }
}
