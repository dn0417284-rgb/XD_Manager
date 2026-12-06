import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { StockModule } from '../stock/stock.module';
import { InventoryApplyController } from './receipts.controller';
import { InventoryApplyService } from './receipts.service';

@Module({
  imports: [InfrastructureModule, StockModule],
  controllers: [InventoryApplyController],
  providers: [InventoryApplyService],
})
export class InventoryApplyModule {}
