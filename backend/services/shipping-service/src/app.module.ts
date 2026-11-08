import { Module } from '@nestjs/common';
import { CarriersModule } from './modules/carriers/carriers.module';
import { ShipmentsModule } from './modules/shipments/shipments.module';

@Module({ imports: [CarriersModule, ShipmentsModule] })
export class AppModule {}
