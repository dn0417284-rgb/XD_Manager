import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { In, IsNull, Repository, type FindOptionsWhere } from 'typeorm';
import {
  NOTIFICATION_ROLES,
  NOTIFICATION_TYPES,
  NotificationEntity,
  toNotification,
  type Notification,
  type NotificationRole,
  type NotificationType,
} from './notification.entity';
import type { NotificationViewer } from '../../auth/notification-access.guard';

export interface CreateNotificationCommand {
  recipientId: string | null;
  recipientRole: NotificationRole | null;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
}

export interface NotificationListResult {
  data: Notification[];
  unreadCount: number;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notifications: Repository<NotificationEntity>,
  ) {}

  // Danh sách thông báo gửi trực tiếp cho user hoặc gửi theo vai trò của user, kèm số chưa đọc.
  async listForViewer(viewer: NotificationViewer, limit = 50): Promise<NotificationListResult> {
    const take = Math.min(Math.max(limit, 1), 100);
    const where = this.viewerWhere(viewer);
    const rows = await this.notifications.find({
      where,
      order: { createdAt: 'DESC', id: 'DESC' },
      take,
    });
    const unreadCount = await this.notifications.count({ where: this.viewerWhere(viewer, true) });
    return { data: rows.map(toNotification), unreadCount };
  }

  // Đánh dấu một thông báo đã đọc; chỉ cho phép khi thông báo thuộc về user hoặc vai trò của user.
  async markRead(id: string, viewer: NotificationViewer): Promise<Notification> {
    const notification = await this.notifications.findOneBy({ id });
    if (!notification || !this.belongsToViewer(notification, viewer)) {
      throw new NotFoundException('Không tìm thấy thông báo.');
    }
    if (!notification.isRead) {
      await this.notifications.update({ id }, { isRead: true });
      notification.isRead = true;
    }
    return toNotification(notification);
  }

  async markAllRead(viewer: NotificationViewer): Promise<{ updated: number }> {
    const roles = this.normalizeRoles(viewer.roles);
    const userResult = await this.notifications.update(
      { recipientId: viewer.userId, isRead: false },
      { isRead: true },
    );
    let updated = userResult.affected ?? 0;
    if (roles.length) {
      const roleResult = await this.notifications.update(
        { recipientId: IsNull(), recipientRole: In(roles), isRead: false },
        { isRead: true },
      );
      updated += roleResult.affected ?? 0;
    }
    return { updated };
  }

  // Endpoint nội bộ: các service khác bắn sự kiện tạo thông báo sang.
  async create(input: unknown): Promise<Notification> {
    const command = this.normalizeCreate(input);
    const entity = this.notifications.create({
      id: randomUUID(),
      recipientId: command.recipientId,
      recipientRole: command.recipientRole,
      type: command.type,
      title: command.title,
      message: command.message,
      link: command.link,
      isRead: false,
      createdAt: new Date(),
    });
    return toNotification(await this.notifications.save(entity));
  }

  private viewerWhere(viewer: NotificationViewer, unreadOnly = false): FindOptionsWhere<NotificationEntity>[] {
    const roles = this.normalizeRoles(viewer.roles);
    const conditions: FindOptionsWhere<NotificationEntity>[] = [
      unreadOnly
        ? { recipientId: viewer.userId, isRead: false }
        : { recipientId: viewer.userId },
    ];
    if (roles.length) {
      conditions.push(
        unreadOnly
          ? { recipientId: IsNull(), recipientRole: In(roles), isRead: false }
          : { recipientId: IsNull(), recipientRole: In(roles) },
      );
    }
    return conditions;
  }

  private belongsToViewer(notification: NotificationEntity, viewer: NotificationViewer): boolean {
    if (notification.recipientId) return notification.recipientId === viewer.userId;
    if (notification.recipientRole) return viewer.roles.includes(notification.recipientRole);
    return false;
  }

  private normalizeRoles(roles: readonly string[]): NotificationRole[] {
    return NOTIFICATION_ROLES.filter((role) => roles.includes(role));
  }

  private normalizeCreate(input: unknown): CreateNotificationCommand {
    const body = (input ?? {}) as Record<string, unknown>;

    const type = body.type;
    if (typeof type !== 'string' || !NOTIFICATION_TYPES.includes(type as NotificationType)) {
      throw new BadRequestException('Loại thông báo không hợp lệ.');
    }

    const title = this.requiredText(body.title, 'Tiêu đề', 255);
    const message = this.requiredText(body.message, 'Nội dung', 1000);

    const recipientId = this.optionalId(body.recipientId);
    let recipientRole: NotificationRole | null = null;
    if (body.recipientRole !== undefined && body.recipientRole !== null) {
      if (
        typeof body.recipientRole !== 'string' ||
        !NOTIFICATION_ROLES.includes(body.recipientRole as NotificationRole)
      ) {
        throw new BadRequestException('Vai trò nhận thông báo không hợp lệ.');
      }
      recipientRole = body.recipientRole as NotificationRole;
    }
    if (!recipientId && !recipientRole) {
      throw new BadRequestException('Cần chỉ định người nhận hoặc vai trò nhận thông báo.');
    }

    const link =
      typeof body.link === 'string' && body.link.trim() ? body.link.trim().slice(0, 500) : null;

    return { recipientId, recipientRole, type: type as NotificationType, title, message, link };
  }

  private requiredText(value: unknown, label: string, maxLength: number): string {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${label} không được để trống.`);
    }
    return value.trim().slice(0, maxLength);
  }

  private optionalId(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException('Mã người nhận không hợp lệ.');
    }
    return value.trim();
  }
}
