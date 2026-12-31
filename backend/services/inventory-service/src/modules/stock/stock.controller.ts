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
import { InventoryGatewayGuard, InventoryRoles } from '../../common/gateway-auth.guard';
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

const READ_ROLES = [RoleCodes.OWNER, RoleCodes.WAREHOUSE];
const WRITE_ROLES = [RoleCodes.OWNER, RoleCodes.WAREHOUSE];


@Controller('api/v1/inventory')
@UseGuards(InventoryGatewayGuard)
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
    @Param('productId') productId: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<StockBalanceDto>> {
    requireRole(actor, READ_ROLES);
    return itemResponse(await this.service.getBalance(productId));
  }


  @Patch('balances/:productId/min-stock')
  async setMinStock(
    @Param('productId') productId: string,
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

@Controller('public/v1/inventory')
export class PublicStockController {
  constructor(private readonly service: StockService) {}

  @Get('availability')
  availability() {
    return this.service.publicAvailability();
  }
}


@Controller('stock')
@UseGuards(InventoryGatewayGuard)
@InventoryRoles(RoleCodes.OWNER, RoleCodes.WAREHOUSE)
export class LegacyStockController {
  constructor(private readonly service: StockService) {}

  @Get()
  async list(): Promise<LegacyStockDto[]> {
    return this.service.legacyList();
  }
}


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
