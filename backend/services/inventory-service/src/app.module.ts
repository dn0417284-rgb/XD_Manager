import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { HealthModule } from '../../../shared/health/health.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { RequestIdInterceptor } from './common/request-id.interceptor';
import { buildDataSourceOptions } from './database/data-source';
import { InfrastructureModule } from './infrastructure/infrastructure.module';
import { CountsModule } from './modules/counts/counts.module';
import { InventoryApplyModule } from './modules/receipts/receipts.module';
import { ReservationsModule } from './modules/reservations/reservations.module';
import { StockModule } from './modules/stock/stock.module';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: (): TypeOrmModuleOptions =>
        ({
          ...buildDataSourceOptions(),
          autoLoadEntities: true,
        }) as TypeOrmModuleOptions,
    }),
    HealthModule,
    InfrastructureModule,
    StockModule,
    ReservationsModule,
    InventoryApplyModule,
    CountsModule,
  ],
  providers: [
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: false },
      }),
    },
    { provide: APP_INTERCEPTOR, useClass: RequestIdInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
