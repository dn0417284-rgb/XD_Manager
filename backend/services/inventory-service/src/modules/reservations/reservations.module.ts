import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { StockModule } from '../stock/stock.module';
import {
  InternalReservationsController,
  InventoryReservationsController,
} from './reservations.controller';
import { ReservationEntity, ReservationItemEntity } from './reservations.entity';
import { ReservationsService } from './reservations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ReservationEntity, ReservationItemEntity]),
    InfrastructureModule,
    StockModule,
  ],
  controllers: [InternalReservationsController, InventoryReservationsController],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
