import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { InternalSecretGuard } from '../../auth/internal-secret.guard';
import { ReportingEventDto } from './reporting-event.dto';

@Controller('internal/v1/events')
@UseGuards(InternalSecretGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class EventsController {
  @Post()
  @HttpCode(HttpStatus.OK)
  receive(@Body() event: ReportingEventDto) {
    if (event.type !== 'inventory.stock.updated') {
      return { eventId: event.eventId, type: event.type, processed: false, unsupported: true };
    }
    return { eventId: event.eventId, type: event.type, processed: true };
  }
}
