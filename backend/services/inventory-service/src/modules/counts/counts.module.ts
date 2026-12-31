import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { StockModule } from '../stock/stock.module';
import { CountsController } from './counts.controller';
import { CountsService } from './counts.service';
import {
  InventoryLockEntity,
  StockAdjustmentEntity,
  StockCountEntity,
  StockCountItemEntity,
} from './counts.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StockCountEntity,
      StockCountItemEntity,
      StockAdjustmentEntity,
      InventoryLockEntity,
    ]),
    InfrastructureModule,
    StockModule,
  ],
  controllers: [CountsController],
  providers: [CountsService],
})
export class CountsModule {}
