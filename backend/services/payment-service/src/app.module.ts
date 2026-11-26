import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { PaymentsModule } from './modules/payments/payments.module';
import { AttemptsModule } from './modules/attempts/attempts.module';
import { RefundsModule } from './modules/refunds/refunds.module';
import { CodModule } from './modules/cod/cod.module';
import { SettlementsModule } from './modules/settlements/settlements.module';
import { PaymentWorker } from './payment.worker';
import { PaymentDatabaseModule } from './database/database.module';

@Module({ imports: [PaymentDatabaseModule, HealthModule, PaymentsModule, AttemptsModule, RefundsModule, CodModule, SettlementsModule], providers: [PaymentWorker] })
export class AppModule {}
