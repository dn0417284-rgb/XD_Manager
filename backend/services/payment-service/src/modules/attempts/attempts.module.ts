import { Module } from '@nestjs/common';
import { AttemptsController } from './attempts.controller';
import { AttemptsService } from './attempts.service';
import { PaymentsModule } from '../payments/payments.module';
import { MomoModule } from '../../integrations/momo/momo.module';
@Module({ imports: [PaymentsModule, MomoModule], controllers: [AttemptsController],
  providers: [AttemptsService], exports: [AttemptsService] })
export class AttemptsModule {}

