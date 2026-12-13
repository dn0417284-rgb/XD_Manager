import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShipmentsController } from './shipments.controller';
import { InternalShipmentsController } from './internal-shipments.controller';
import { ShipmentsService } from './shipments.service';
import { GhnAdapter } from '../../integrations/ghn/ghn.adapter';
import { ShippingAuthGuard } from '../../shipping.auth';
import { ShipmentEntity, ShipmentStatusHistoryEntity } from './shipments.entity';
import { ShipmentGatewayGuard, ShipmentInternalGuard } from './shipment-access.guards';

@Module({ imports: [TypeOrmModule.forFeature([ShipmentEntity, ShipmentStatusHistoryEntity])], controllers: [ShipmentsController, InternalShipmentsController], providers: [ShipmentsService, GhnAdapter, ShippingAuthGuard, ShipmentGatewayGuard, ShipmentInternalGuard] })
export class ShipmentsModule {}
