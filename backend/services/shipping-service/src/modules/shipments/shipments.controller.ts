import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ShippingAuthGuard } from '../../shipping.auth';
import type { ShipmentDto } from './shipments.dto';
import { ShipmentsService } from './shipments.service';

@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly service: ShipmentsService) {}

  @Get('tracking/:trackingCode')
  @UseGuards(ShippingAuthGuard)
  track(@Param('trackingCode') code: string) { return this.service.track(code); }

  @Get()
  list(): ShipmentDto[] {
    return this.service.list();
  }
}
