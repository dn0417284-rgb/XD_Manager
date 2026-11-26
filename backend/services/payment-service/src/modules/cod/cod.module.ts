import { Module } from '@nestjs/common';
import { CodController } from './cod.controller';
import { CodService } from './cod.service';
import { PaymentsModule } from '../payments/payments.module';

@Module({ imports: [PaymentsModule], controllers: [CodController],
  providers: [CodService], exports: [CodService] })
export class CodModule {}

