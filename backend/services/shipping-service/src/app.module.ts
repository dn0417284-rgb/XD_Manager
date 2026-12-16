import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ShipmentsModule } from './modules/shipments/shipments.module';
import { buildDataSourceOptions } from './database/data-source';

@Module({ imports: [
  TypeOrmModule.forRootAsync({ useFactory: (): TypeOrmModuleOptions => ({ ...buildDataSourceOptions(), autoLoadEntities: true }) as TypeOrmModuleOptions }),
  HealthModule, ShipmentsModule,
] })
export class AppModule {}
