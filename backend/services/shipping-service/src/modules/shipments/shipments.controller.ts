import { BadRequestException, Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { ShippingAuthGuard } from '../../shipping.auth';
import { ShipmentGatewayGuard, requireShipmentRole, type ShipmentRequest } from './shipment-access.guards';
import { parseUpdateShipmentStatus } from './shipments.dto';
import { ShipmentsService } from './shipments.service';

@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly service: ShipmentsService) {}

  @Get('tracking/:trackingCode')
  @UseGuards(ShippingAuthGuard)
  track(@Param('trackingCode') code: string) { return this.service.track(code); }

  @Get()
  @UseGuards(ShipmentGatewayGuard)
  list(@Req() request: ShipmentRequest) {
    requireShipmentRole(request.shipmentIdentity!, 'OWNER', 'WAREHOUSE');
    return this.service.list();
  }

  @Get('by-order/:orderId')
  @UseGuards(ShipmentGatewayGuard)
  findByOrder(@Param('orderId') orderId: string, @Req() request: ShipmentRequest) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    const identity = request.shipmentIdentity!;
    const canReadAll = identity.roles.some(role => role === 'OWNER' || role === 'WAREHOUSE');
    requireShipmentRole(identity, 'CUSTOMER', 'OWNER', 'WAREHOUSE');
    return this.service.findByOrder(orderId, identity.userId, canReadAll);
  }

  @Get('by-tracking/:trackingCode')
  @UseGuards(ShipmentGatewayGuard)
  findByTrackingCode(@Param('trackingCode') trackingCode: string, @Req() request: ShipmentRequest) {
    requireShipmentRole(request.shipmentIdentity!, 'CUSTOMER');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(trackingCode)) throw new BadRequestException('Mã vận đơn không hợp lệ.');
    return this.service.findByTrackingCode(trackingCode, request.shipmentIdentity!.userId);
  }

  @Patch(':id/status')
  @UseGuards(ShipmentGatewayGuard)
  updateStatus(@Param('id') id: string, @Body() body: unknown, @Req() request: ShipmentRequest) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new BadRequestException('Mã vận chuyển không hợp lệ.');
    const identity = request.shipmentIdentity!;
    requireShipmentRole(identity, 'OWNER');
    return this.service.updateStatus(id, parseUpdateShipmentStatus(body), identity.userId);
  }
}
