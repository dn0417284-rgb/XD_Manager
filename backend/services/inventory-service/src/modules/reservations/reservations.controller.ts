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
import { InternalSecretGuard } from '../../common/internal-secret.guard';
import {
  ListReservationsQueryDto,
  ReserveDto,
  type ReservationDto,
} from './reservations.dto';
import { ReservationsService } from './reservations.service';

const READ_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER, RoleCodes.WAREHOUSE];

/**
 * API nội bộ cho các dịch vụ khác (Sales) giữ/xuất/giải phóng hàng.
 * Chỉ dịch vụ nội bộ hợp lệ mới gọi được (x-internal-secret khi đã cấu hình).
 */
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

/** API người dùng: tra cứu reservation phục vụ vận hành kho. */
@Controller('api/v1/inventory/reservations')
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
