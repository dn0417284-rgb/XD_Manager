import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { SupplyGatewayGuard } from '../../common/gateway-auth.guard';
import { SupplierEntity } from '../suppliers/suppliers.entity';
import { ReceiptsController } from './receipts.controller';
import { ReceiptEntity, ReceiptItemEntity } from './receipts.entity';
import { ReceiptsService } from './receipts.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ReceiptEntity, ReceiptItemEntity, SupplierEntity]),
    InfrastructureModule,
  ],
  controllers: [ReceiptsController],
  providers: [ReceiptsService, SupplyGatewayGuard],
  exports: [ReceiptsService],
})
export class ReceiptsModule {}
