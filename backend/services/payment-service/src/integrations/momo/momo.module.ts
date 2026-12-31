import { Module } from '@nestjs/common';
import { MomoAdapter } from './momo.adapter';

import { PaymentRelayController, RelayAdminGuard } from './payment-relay.controller';
import { PaymentRelayService } from './payment-relay.service';

@Module({
  controllers: [PaymentRelayController],
  providers: [MomoAdapter, PaymentRelayService, RelayAdminGuard],
  exports: [MomoAdapter],
})
export class MomoModule {}
