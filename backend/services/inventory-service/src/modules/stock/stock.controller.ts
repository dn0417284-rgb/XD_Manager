import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { requireRole, RoleCodes } from '../../common/access';
import { itemResponse, type ItemResponse, type ListResponse } from '../../common/api-response';
import { CurrentActor, type ActorContext } from '../../common/current-actor.decorator';
import { InternalSecretGuard } from '../../common/internal-secret.guard';
import {
  CreateOpeningDto,
  ListBalancesQueryDto,
  ListMovementsQueryDto,
  SetMinStockDto,
  type LegacyStockDto,
  type OpeningResultDto,
  type StockBalanceDto,
  type StockMovementDto,
} from './stock.dto';
import { StockService } from './stock.service';
import { StockOperationEntity } from './stock.entity';

const READ_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER, RoleCodes.WAREHOUSE];
const WRITE_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER, RoleCodes.WAREHOUSE];

/** API người dùng: số dư tồn, nhật ký biến động, tồn đầu kỳ. */
@Controller('api/v1/inventory')
export class StockController {
  constructor(private readonly service: StockService) {}

  @Get('balances')
  async listBalances(
    @Query() query: ListBalancesQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<StockBalanceDto>> {
    requireRole(actor, READ_ROLES);
    return this.service.listBalances(query);
  }

  @Get('balances/:productId')
  async getBalance(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<StockBalanceDto>> {
    requireRole(actor, READ_ROLES);
    return itemResponse(await this.service.getBalance(productId));
  }

  /** Chính sách ngưỡng tồn tối thiểu (cảnh báo tồn thấp). */
  @Patch('balances/:productId/min-stock')
  async setMinStock(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: SetMinStockDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<StockBalanceDto>> {
    requireRole(actor, WRITE_ROLES);
    return itemResponse(await this.service.setMinStock(productId, dto, actor));
  }

  @Get('movements')
  async listMovements(
    @Query() query: ListMovementsQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<StockMovementDto>> {
    requireRole(actor, READ_ROLES);
    return this.service.listMovements(query);
  }

  /** Tồn đầu kỳ: ghi OPENING movement và cộng on_hand (idempotent theo nội dung). */
  @Post('openings')
  @HttpCode(HttpStatus.OK)
  async createOpening(
    @Body() dto: CreateOpeningDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<OpeningResultDto>> {
    requireRole(actor, WRITE_ROLES);
    return itemResponse(await this.service.createOpening(dto, actor));
  }
}

/** Tương thích legacy admin-portal: GET /stock trả mảng tồn phẳng. */
@Controller('stock')
export class LegacyStockController {
  constructor(private readonly service: StockService) {}

  @Get()
  async list(): Promise<LegacyStockDto[]> {
    return this.service.legacyList();
  }
}

/** API nội bộ: tra cứu trạng thái lệnh kho theo operationId. */
@Controller('internal/v1/operations')
@UseGuards(InternalSecretGuard)
export class InternalOperationsController {
  constructor(private readonly service: StockService) {}

  @Get(':operationId')
  async get(
    @Param('operationId', new ParseUUIDPipe()) operationId: string,
  ): Promise<ItemResponse<StockOperationEntity>> {
    return itemResponse(await this.service.getOperationById(operationId));
  }
}
