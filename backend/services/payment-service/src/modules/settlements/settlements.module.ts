import { Module } from '@nestjs/common';
import { SettlementsController } from './settlements.controller';
import { SettlementsService } from './settlements.service';
import { PaymentsModule } from '../payments/payments.module';

@Module({ imports: [PaymentsModule], controllers: [SettlementsController],
  providers: [SettlementsService], exports: [SettlementsService] })
export class SettlementsModule {}

