import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { requireRole, RoleCodes } from '../../common/access';
import { itemResponse, type ItemResponse, type ListResponse } from '../../common/api-response';
import { CurrentActor, type ActorContext } from '../../common/current-actor.decorator';
import {
  CancelReceiptDto,
  ConfirmReceiptDto,
  CreateReceiptDto,
  ListReceiptsQueryDto,
  UpdateReceiptDto,
  type ConfirmReceiptResultDto,
  type ReceiptDto,
} from './receipts.dto';
import { ReceiptsService } from './receipts.service';

const RECEIPT_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER, RoleCodes.WAREHOUSE];

/** API nghiệp vụ nhập hàng theo /api/v1 (docs/06-hop-dong-api.md). */
@Controller('api/v1/receipts')
export class ReceiptsController {
  constructor(private readonly service: ReceiptsService) {}

  @Get()
  async list(
    @Query() query: ListReceiptsQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<ReceiptDto>> {
    requireRole(actor, RECEIPT_ROLES);
    return this.service.list(query);
  }

  @Post()
  async create(
    @Body() dto: CreateReceiptDto,
    @CurrentActor() actor: ActorContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ItemResponse<ReceiptDto>> {
    requireRole(actor, RECEIPT_ROLES);
    return itemResponse(await this.service.create(dto, actor, idempotencyKey));
  }

  @Get(':id')
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<ReceiptDto>> {
    requireRole(actor, RECEIPT_ROLES);
    return itemResponse(await this.service.getById(id));
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateReceiptDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<ReceiptDto>> {
    requireRole(actor, RECEIPT_ROLES);
    return itemResponse(await this.service.update(id, dto, actor));
  }

  /** Chốt thực nhận, ghi outbox cộng kho; trả 202 kèm operationId. */
  @Post(':id/confirm')
  @HttpCode(HttpStatus.ACCEPTED)
  async confirm(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ConfirmReceiptDto,
    @CurrentActor() actor: ActorContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ItemResponse<ConfirmReceiptResultDto>> {
    requireRole(actor, RECEIPT_ROLES);
    return itemResponse(await this.service.confirm(id, dto, actor, idempotencyKey));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CancelReceiptDto,
    @CurrentActor() actor: ActorContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ItemResponse<ReceiptDto>> {
    requireRole(actor, RECEIPT_ROLES);
    return itemResponse(await this.service.cancel(id, dto, actor, idempotencyKey));
  }
}
