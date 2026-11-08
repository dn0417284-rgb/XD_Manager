import { Module } from '@nestjs/common';
import { SalesReportsModule } from './modules/sales-reports/sales-reports.module';

@Module({ imports: [SalesReportsModule] })
export class AppModule {}
