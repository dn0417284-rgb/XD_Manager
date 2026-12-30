import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShipmentsModule } from './modules/shipments/shipments.module';
import { buildDataSourceOptions } from './database/data-source';

@Module({ imports: [
  TypeOrmModule.forRootAsync({ useFactory: buildDataSourceOptions }),
  HealthModule, ShipmentsModule,
] })
export class AppModule {}
