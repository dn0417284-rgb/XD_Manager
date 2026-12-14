import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { parseInboundEvent } from './events.dto';
import { EventsService } from './events.service';
import { InternalTokenGuard } from './internal-token.guard';

/**
 * Nếu main.ts đặt setGlobalPrefix('api/v1'), hãy loại đường dẫn này khỏi tiền tố:
 * app.setGlobalPrefix('api/v1', { exclude: ['internal/v1/events'] }).
 */
@Controller('internal/v1/events')
@UseGuards(InternalTokenGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @HttpCode(200)
  receive(@Body() body: unknown) {
    return this.events.handle(parseInboundEvent(body));
  }
}
