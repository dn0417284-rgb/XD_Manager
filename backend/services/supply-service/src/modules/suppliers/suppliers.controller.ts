import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { requireRole, RoleCodes } from '../../common/access';
import { itemResponse, type ItemResponse, type ListResponse } from '../../common/api-response';
import { CurrentActor, type ActorContext } from '../../common/current-actor.decorator';
import {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  ReplaceSupplierProductsDto,
  UpdateSupplierDto,
  type SupplierDto,
  type SupplierProductDto,
} from './suppliers.dto';
import { SuppliersService } from './suppliers.service';

const READ_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER, RoleCodes.WAREHOUSE];
const WRITE_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER];

/** API người dùng theo /api/v1 (docs/06-hop-dong-api.md). */
@Controller('api/v1/suppliers')
export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}

  @Get()
  async list(
    @Query() query: ListSuppliersQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<SupplierDto>> {
    requireRole(actor, READ_ROLES);
    return this.service.list(query);
  }

  @Post()
  async create(
    @Body() dto: CreateSupplierDto,
    @CurrentActor() actor: ActorContext,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<ItemResponse<SupplierDto>> {
    requireRole(actor, WRITE_ROLES);
    return itemResponse(await this.service.create(dto, actor, idempotencyKey));
  }

  @Get(':id')
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<SupplierDto>> {
    requireRole(actor, READ_ROLES);
    return itemResponse(await this.service.getById(id));
  }

  @Get(':id/products')
  async listProducts(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<SupplierProductDto[]>> {
    requireRole(actor, READ_ROLES);
    return itemResponse(await this.service.listProducts(id));
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSupplierDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<SupplierDto>> {
    requireRole(actor, WRITE_ROLES);
    return itemResponse(await this.service.update(id, dto, actor));
  }

  @Put(':id/products')
  async replaceProducts(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceSupplierProductsDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<SupplierProductDto[]>> {
    requireRole(actor, WRITE_ROLES);
    return itemResponse(await this.service.replaceProducts(id, dto, actor));
  }
}

/**
 * Tương thích legacy: admin-portal gọi GET /api/suppliers qua Gateway và mong nhận
 * mảng phẳng ({id,name}). Không bọc envelope ở route này.
 */
@Controller('suppliers')
export class SuppliersLegacyController {
  constructor(private readonly service: SuppliersService) {}

  @Get()
  async list(): Promise<SupplierDto[]> {
    return this.service.listAll();
  }
}
