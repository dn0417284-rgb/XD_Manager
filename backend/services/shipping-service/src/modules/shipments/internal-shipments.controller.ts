import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ShipmentInternalGuard } from "./shipment-access.guards";
import { parseCreateInternalShipment } from "./shipments.dto";
import { ShipmentsService } from "./shipments.service";

@Controller("internal/shipments")
@UseGuards(ShipmentInternalGuard)
export class InternalShipmentsController {
  constructor(private readonly shipments: ShipmentsService) {}

  @Post()
  create(@Body() body: unknown) {
    return this.shipments.create(parseCreateInternalShipment(body));
  }

  @Delete("by-order/:orderId")
  cancel(@Param("orderId") orderId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId))
      throw new BadRequestException("Mã đơn hàng không hợp lệ.");
    return this.shipments.cancelCreation(orderId);
  }

  @Get("by-order/:orderId")
  findByOrder(@Param("orderId") orderId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) throw new BadRequestException("Mã đơn hàng không hợp lệ.");
    return this.shipments.findInternalByOrder(orderId);
  }
}
