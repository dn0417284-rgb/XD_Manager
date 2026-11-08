import { Module } from '@nestjs/common';
import { ReceiptsModule } from './modules/receipts/receipts.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';

@Module({ imports: [ReceiptsModule, SuppliersModule] })
export class AppModule {}
