import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { InventoryGatewayGuard } from '../../common/gateway-auth.guard';
import {
  InternalOperationsController,
  LegacyStockController,
  PublicStockController,
  StockController,
} from './stock.controller';
import { StockBalanceEntity, StockMovementEntity, StockOperationEntity } from './stock.entity';
import { StockService } from './stock.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([StockBalanceEntity, StockMovementEntity, StockOperationEntity]),
    InfrastructureModule,
  ],
  controllers: [StockController, LegacyStockController, InternalOperationsController, PublicStockController],
  providers: [StockService, InventoryGatewayGuard],
  exports: [StockService, InventoryGatewayGuard],
})
export class StockModule {}
