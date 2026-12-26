import { Module } from '@nestjs/common';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { buildDataSourceOptions } from './data-source';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: (): TypeOrmModuleOptions =>
        ({ ...buildDataSourceOptions(), autoLoadEntities: true }) as TypeOrmModuleOptions,
    }),
  ],
})
export class NotificationDatabaseModule {}
