import { Module } from '@nestjs/common';
import { ReportingAuthGuard } from '../../auth/reporting-auth.guard';
import { SalesReportsController } from './sales-reports.controller';
import { SalesReportsService } from './sales-reports.service';
import { ReportingDataService } from './reporting-data.service';

@Module({ controllers: [SalesReportsController], providers: [SalesReportsService, ReportingDataService, ReportingAuthGuard] })
export class SalesReportsModule {}
