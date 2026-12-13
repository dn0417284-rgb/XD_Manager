import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { CarriersModule } from './modules/carriers/carriers.module';
import { ShipmentsModule } from './modules/shipments/shipments.module';
import { buildDataSourceOptions } from './database/data-source';

@Module({ imports: [
  TypeOrmModule.forRootAsync({ useFactory: (): TypeOrmModuleOptions => ({ ...buildDataSourceOptions(), autoLoadEntities: true }) as TypeOrmModuleOptions }),
  HealthModule, CarriersModule, ShipmentsModule,
] })
export class AppModule {}
