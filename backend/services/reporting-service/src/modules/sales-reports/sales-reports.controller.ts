import { Controller, Get, UseGuards } from '@nestjs/common';
import { ReportingAuthGuard } from '../../auth/reporting-auth.guard';
import type { SalesReportDto } from './sales-reports.dto';
import { SalesReportsService } from './sales-reports.service';

@Controller('sales-reports')
@UseGuards(ReportingAuthGuard)
export class SalesReportsController {
  constructor(private readonly service: SalesReportsService) {}

  @Get()
  summary(): Promise<SalesReportDto> {
    return this.service.summary();
  }
}
