import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersModule } from './modules/orders/orders.module';

@Module({
  imports: [
    HealthModule,
    TypeOrmModule.forRoot({
      type: 'mysql',
      url: process.env.DATABASE_URL,
      autoLoadEntities: true,
      synchronize: false, // schema lấy từ xd_sales.sql, không để TypeORM tự sửa bảng
    }),
    OrdersModule,
  ],
})
export class AppModule {}