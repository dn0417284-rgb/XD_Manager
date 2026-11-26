import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { itemResponse, type ItemResponse } from '../../common/api-response';
import { InternalSecretGuard } from '../../common/internal-secret.guard';
import { IncomingEventDto, type EventAckDto } from './events.dto';
import { EventsService } from './events.service';

/**
 * Inbox API nội bộ: các service (inventory-service) đẩy sự kiện vào Supply.
 * Chỉ dịch vụ nội bộ hợp lệ (x-internal-secret khi đã cấu hình) mới gọi được.
 */
@Controller('internal/v1/events')
@UseGuards(InternalSecretGuard)
export class EventsController {
  constructor(private readonly service: EventsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async receive(@Body() dto: IncomingEventDto): Promise<ItemResponse<EventAckDto>> {
    return itemResponse(await this.service.handle(dto));
  }
}
