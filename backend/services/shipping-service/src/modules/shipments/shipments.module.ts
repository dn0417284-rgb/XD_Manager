import { Module } from '@nestjs/common';
import { ShipmentsController } from './shipments.controller';
import { ShipmentsService } from './shipments.service';
import { GhnAdapter } from '../../integrations/ghn/ghn.adapter';
import { ShippingAuthGuard } from '../../shipping.auth';

@Module({ controllers: [ShipmentsController], providers: [ShipmentsService, GhnAdapter, ShippingAuthGuard] })
export class ShipmentsModule {}
