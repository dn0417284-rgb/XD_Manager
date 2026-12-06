import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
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
  providers: [ReceiptsService],
  exports: [ReceiptsService],
})
export class ReceiptsModule {}
