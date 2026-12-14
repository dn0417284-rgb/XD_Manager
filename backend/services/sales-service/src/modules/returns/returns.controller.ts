import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  parseCreateReturn, parseDecideReturn, parseInspectReturn,
} from './returns.dto';
import { ReturnsService } from './returns.service';

@Controller('returns')
export class ReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Post()
  create(@Body() body: unknown) {
    return this.returns.create(parseCreateReturn(body));
  }

  @Get()
  list(
    @Query('orderId') orderId?: string,
    @Query('customerId') customerId?: string,
    @Query('status') status?: string,
  ) {
    return this.returns.list({ orderId, customerId, status });
  }

  @Get(':id')
  find(@Param('id') id: string) {
    return this.returns.find(id);
  }

  @Patch(':id/decision')
  decide(@Param('id') id: string, @Body() body: unknown) {
    return this.returns.decide(id, parseDecideReturn(body));
  }

  @Patch(':id/inspection')
  inspect(@Param('id') id: string, @Body() body: unknown) {
    return this.returns.inspect(id, parseInspectReturn(body));
  }

  @Post(':id/close')
  close(@Param('id') id: string, @Body() body: { actorId?: unknown; reason?: unknown }) {
    return this.returns.close(id, body);
  }
}
