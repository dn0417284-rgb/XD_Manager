import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { requireRole, RoleCodes } from '../../common/access';
import { itemResponse, type ItemResponse, type ListResponse } from '../../common/api-response';
import { CurrentActor, type ActorContext } from '../../common/current-actor.decorator';
import { InventoryGatewayGuard } from '../../common/gateway-auth.guard';
import { InternalSecretGuard } from '../../common/internal-secret.guard';
import {
  ListReservationsQueryDto,
  ReserveDto,
  type ReservationDto,
} from './reservations.dto';
import { ReservationsService } from './reservations.service';

const READ_ROLES = [RoleCodes.OWNER, RoleCodes.WAREHOUSE];





@Controller('internal/v1')
@UseGuards(InternalSecretGuard)
export class InternalReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @Post('reservations')
  @HttpCode(HttpStatus.OK)
  async reserve(@Body() dto: ReserveDto): Promise<ItemResponse<ReservationDto>> {
    return itemResponse(await this.service.reserve(dto, { id: null, role: null }));
  }

  @Post('reservations/:id/release')
  @HttpCode(HttpStatus.OK)
  async release(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ItemResponse<ReservationDto>> {
    return itemResponse(await this.service.release(id, { id: null, role: null }));
  }

  @Post('reservations/:id/consume')
  @HttpCode(HttpStatus.OK)
  async consume(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ItemResponse<ReservationDto>> {
    return itemResponse(await this.service.consume(id, { id: null, role: null }));
  }
}


@Controller('api/v1/inventory/reservations')
@UseGuards(InventoryGatewayGuard)
export class InventoryReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @Get()
  async list(
    @Query() query: ListReservationsQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<ReservationDto>> {
    requireRole(actor, READ_ROLES);
    return this.service.list(query);
  }

  @Get('by-operation/:operationId')
  async getByOperation(
    @Param('operationId', new ParseUUIDPipe()) operationId: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<ReservationDto>> {
    requireRole(actor, READ_ROLES);
    return itemResponse(await this.service.getByOperationId(operationId));
  }
}
