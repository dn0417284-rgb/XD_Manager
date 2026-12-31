import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";
import { itemResponse, type ItemResponse } from "../../common/api-response";
import { InternalSecretGuard } from "../../common/internal-secret.guard";
import { IncomingEventDto, type EventAckDto } from "./events.dto";
import { EventsService } from "./events.service";

@Controller("internal/v1/events")
@UseGuards(InternalSecretGuard)
export class EventsController {
  constructor(private readonly service: EventsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async receive(
    @Body() dto: IncomingEventDto,
  ): Promise<ItemResponse<EventAckDto>> {
    return itemResponse(await this.service.handle(dto));
  }
}
