import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { InternalSecretGuard } from '../../auth/internal-secret.guard';
import type { Notification } from './notification.entity';
import { NotificationsService } from './notifications.service';

// Endpoint nội bộ để các service khác bắn sự kiện tạo thông báo sang.
@Controller('internal/v1/notifications')
@UseGuards(InternalSecretGuard)
export class InternalNotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: unknown): Promise<Notification> {
    return this.service.create(body);
  }
}
