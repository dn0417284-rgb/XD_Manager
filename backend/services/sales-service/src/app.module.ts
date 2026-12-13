import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { buildDataSourceOptions } from './database/data-source';
import { OrdersModule } from './modules/orders/orders.module';
import { CartModule } from './modules/cart/cart.module';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: (): TypeOrmModuleOptions => ({
        ...buildDataSourceOptions(),
        autoLoadEntities: true,
      }) as TypeOrmModuleOptions,
    }),
    HealthModule,
    OrdersModule,
    CartModule,
  ],
})
export class AppModule {}
