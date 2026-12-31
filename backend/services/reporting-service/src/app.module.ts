import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { SalesReportsModule } from './modules/sales-reports/sales-reports.module';
import { EventsController } from './modules/events/events.controller';
import { InternalSecretGuard } from './auth/internal-secret.guard';

@Module({ imports: [HealthModule, SalesReportsModule], controllers: [EventsController], providers: [InternalSecretGuard] })
export class AppModule {}
