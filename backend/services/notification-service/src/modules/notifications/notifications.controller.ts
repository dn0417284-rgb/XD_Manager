import { Controller, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { NotificationAccessGuard, requireViewer } from '../../auth/notification-access.guard';
import type { Notification } from './notification.entity';
import { NotificationsService, type NotificationListResult } from './notifications.service';

@Controller('v1/notifications')
@UseGuards(NotificationAccessGuard)
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  // Danh sách thông báo của user/vai trò đang đăng nhập kèm số lượng chưa đọc.
  @Get()
  list(@Req() request: Request, @Query('limit') limit?: string): Promise<NotificationListResult> {
    const viewer = requireViewer(request);
    const parsed = limit ? Number.parseInt(limit, 10) : 50;
    return this.service.listForViewer(viewer, Number.isNaN(parsed) ? 50 : parsed);
  }

  // Đánh dấu đã đọc tất cả thông báo của user/vai trò hiện tại.
  @Patch('read-all')
  markAllRead(@Req() request: Request): Promise<{ updated: number }> {
    return this.service.markAllRead(requireViewer(request));
  }

  @Patch(':id/read')
  markRead(@Req() request: Request, @Param('id') id: string): Promise<Notification> {
    return this.service.markRead(id, requireViewer(request));
  }
}
