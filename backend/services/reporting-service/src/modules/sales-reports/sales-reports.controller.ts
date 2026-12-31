import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ReportingAuthGuard } from '../../auth/reporting-auth.guard';
import type { SalesReportDto } from './sales-reports.dto';
import { SalesReportsService } from './sales-reports.service';
import { ReportingDataService } from './reporting-data.service';

@Controller('sales-reports')
@UseGuards(ReportingAuthGuard)
export class SalesReportsController {
  constructor(private readonly service: SalesReportsService, private readonly reports: ReportingDataService) {}

  @Get()
  summary(): Promise<SalesReportDto> {
    return this.service.summary();
  }

  @Get('revenue')
  revenue(@Query('from') from?: string, @Query('to') to?: string, @Query('groupBy') groupBy?: 'day' | 'month') { return this.reports.revenue(from, to, groupBy === 'month' ? 'month' : 'day'); }

  @Get('orders')
  orders(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.orders(from, to); }

  @Get('products')
  products(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.products(from, to); }

  @Get('customers')
  customers(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.customers(from, to); }

  @Get('restock-recommendations')
  restockRecommendations(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.restockRecommendations(from, to); }

  @Get('inventory')
  inventory(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.inventory(from, to); }

  @Get('payments')
  payments(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.payments(from, to); }

  @Get('receipts')
  receipts(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.receipts(from, to); }

  @Get('suppliers')
  suppliers(@Query('from') from?: string, @Query('to') to?: string) { return this.reports.suppliers(from, to); }
}
