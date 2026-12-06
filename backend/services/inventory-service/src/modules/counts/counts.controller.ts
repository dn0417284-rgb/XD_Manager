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
} from '@nestjs/common';
import { requireRole, RoleCodes } from '../../common/access';
import { itemResponse, type ItemResponse, type ListResponse } from '../../common/api-response';
import { CurrentActor, type ActorContext } from '../../common/current-actor.decorator';
import {
  CountActionDto,
  CreateCountDto,
  ListCountsQueryDto,
  UpdateCountDto,
  type ApplyCountResultDto,
  type CountDto,
} from './counts.dto';
import { CountsService } from './counts.service';

const COUNT_ROLES = [RoleCodes.ADMIN, RoleCodes.OWNER, RoleCodes.WAREHOUSE];
/** Duyệt/áp dụng kiểm kê chỉ OWNER. */
const APPROVER_ROLES = [RoleCodes.OWNER];

/** API kiểm kê theo /api/v1/inventory/counts (docs/06-hop-dong-api.md). */
@Controller('api/v1/inventory/counts')
export class CountsController {
  constructor(private readonly service: CountsService) {}

  @Get()
  async list(
    @Query() query: ListCountsQueryDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ListResponse<CountDto>> {
    requireRole(actor, COUNT_ROLES);
    return this.service.list(query);
  }

  @Post()
  async create(
    @Body() dto: CreateCountDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<CountDto>> {
    requireRole(actor, COUNT_ROLES);
    return itemResponse(await this.service.create(dto, actor));
  }

  @Get(':id')
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<CountDto>> {
    requireRole(actor, COUNT_ROLES);
    return itemResponse(await this.service.getById(id));
  }

  @Patch(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCountDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<CountDto>> {
    requireRole(actor, COUNT_ROLES);
    return itemResponse(await this.service.update(id, dto, actor));
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  async submit(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CountActionDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<CountDto>> {
    requireRole(actor, COUNT_ROLES);
    return itemResponse(await this.service.submit(id, dto, actor));
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  async approve(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CountActionDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<CountDto>> {
    requireRole(actor, APPROVER_ROLES);
    return itemResponse(await this.service.approve(id, dto, actor));
  }

  @Post(':id/apply')
  @HttpCode(HttpStatus.OK)
  async apply(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CountActionDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<ApplyCountResultDto>> {
    requireRole(actor, APPROVER_ROLES);
    return itemResponse(await this.service.apply(id, dto, actor));
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CountActionDto,
    @CurrentActor() actor: ActorContext,
  ): Promise<ItemResponse<CountDto>> {
    requireRole(actor, COUNT_ROLES);
    return itemResponse(await this.service.cancel(id, dto, actor));
  }
}
