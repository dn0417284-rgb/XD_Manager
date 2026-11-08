import { Module } from '@nestjs/common';
import { StockModule } from './modules/stock/stock.module';

@Module({ imports: [StockModule] })
export class AppModule {}
