import { Module } from '@nestjs/common';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';
import { PaymentsModule } from '../payments/payments.module';
import { MomoModule } from '../../integrations/momo/momo.module';

@Module({ imports: [PaymentsModule, MomoModule], controllers: [RefundsController],
  providers: [RefundsService], exports: [RefundsService] })
export class RefundsModule {}

