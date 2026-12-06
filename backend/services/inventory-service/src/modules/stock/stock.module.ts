import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import {
  InternalOperationsController,
  LegacyStockController,
  StockController,
} from './stock.controller';
import { StockBalanceEntity, StockMovementEntity, StockOperationEntity } from './stock.entity';
import { StockService } from './stock.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([StockBalanceEntity, StockMovementEntity, StockOperationEntity]),
    InfrastructureModule,
  ],
  controllers: [StockController, LegacyStockController, InternalOperationsController],
  providers: [StockService],
  exports: [StockService],
})
export class StockModule {}
