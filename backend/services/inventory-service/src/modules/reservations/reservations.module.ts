import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module';
import { StockModule } from '../stock/stock.module';
import {
  InternalReservationsController,
  InventoryDamagedReturnsController,
  InventoryReservationsController,
} from './reservations.controller';
import { DamagedReturnEntity, ReservationEntity, ReservationItemEntity } from './reservations.entity';
import { ReservationExpiryService } from './reservation-expiry.service';
import { ReservationsService } from './reservations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([ReservationEntity, ReservationItemEntity, DamagedReturnEntity]),
    InfrastructureModule,
    StockModule,
  ],
  controllers: [InternalReservationsController, InventoryReservationsController, InventoryDamagedReturnsController],
  providers: [ReservationsService, ReservationExpiryService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
