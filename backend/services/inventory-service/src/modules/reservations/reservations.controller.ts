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
  ListDamagedReturnsQueryDto,
  ListReservationsQueryDto,
  ReserveDto,
  ReturnReservationDto,
  type DamagedReturnDto,
  type ReservationDto,
} from './reservations.dto';
import { ReservationsService } from './reservations.service';

const READ_ROLES = [RoleCodes.OWNER, RoleCodes.WAREHOUSE];





@Controller('internal/v1')
@UseGuards(InternalSecretGuard)
export class InternalReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @Post('reservations/by-operation/:operationId/release')
  @HttpCode(HttpStatus.OK)
  async releaseByOperation(@Param('operationId', new ParseUUIDPipe()) operationId: string): Promise<ItemResponse<ReservationDto>> {
    const reservation = await this.service.getByOperationId(operationId);
    return itemResponse(await this.service.release(reservation.id, { id: null, role: null }));
  }

  @Post('reservations/by-operation/:operationId/consume')
  @HttpCode(HttpStatus.OK)
  async consumeByOperation(@Param('operationId', new ParseUUIDPipe()) operationId: string): Promise<ItemResponse<ReservationDto>> {
    const reservation = await this.service.getByOperationId(operationId);
    return itemResponse(await this.service.consume(reservation.id, { id: null, role: null }));
  }

  @Post('reservations/by-operation/:operationId/return')
  @HttpCode(HttpStatus.OK)
  async returnByOperation(
    @Param('operationId', new ParseUUIDPipe()) operationId: string,
    @Body() dto: ReturnReservationDto,
  ): Promise<ItemResponse<ReservationDto>> {
    const reservation = await this.service.getByOperationId(operationId);
    return itemResponse(await this.service.returnToStock(reservation.id, { id: null, role: null }, dto.items ?? []));
  }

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

  @Post('reservations/:id/return')
  @HttpCode(HttpStatus.OK)
  async returnToStock(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReturnReservationDto,
  ): Promise<ItemResponse<ReservationDto>> {
    return itemResponse(await this.service.returnToStock(id, { id: null, role: null }, dto.items ?? []));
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


// Báo cáo hàng hoàn trả hư hỏng / lỗi thời (không nhập lại tồn bán) cho OWNER / WAREHOUSE.
@Controller('api/v1/inventory/damaged-returns')
@UseGuards(InventoryGatewayGuard)
export class InventoryDamagedReturnsController {
  constructor(private readonly service: ReservationsService) {}

  @Get()
  async list(
    @Query() query: ListDamagedReturnsQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<DamagedReturnDto>> {
    requireRole(actor, READ_ROLES);
    return this.service.listDamagedReturns(query);
  }
}
