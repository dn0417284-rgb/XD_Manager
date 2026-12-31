import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

export const NOTIFICATION_TYPES = [
  'ORDER_CREATED',
  'ORDER_SHIPPING',
  'ORDER_DELIVERED',
  'ORDER_RETURN',
  'LOW_STOCK',
  'STOCK_COUNT_PENDING',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_ROLES = ['CUSTOMER', 'WAREHOUSE', 'OWNER', 'ADMIN'] as const;
export type NotificationRole = (typeof NOTIFICATION_ROLES)[number];

@Entity('notifications')
@Index('idx_notifications_recipient', ['recipientId', 'isRead'])
@Index('idx_notifications_role', ['recipientRole', 'isRead'])
export class NotificationEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  // Người nhận cụ thể; NULL khi thông báo gửi theo vai trò (recipient_role).
  @Column({ name: 'recipient_id', type: 'char', length: 36, nullable: true })
  recipientId!: string | null;

  @Column({ name: 'recipient_role', type: 'enum', enum: NOTIFICATION_ROLES, nullable: true })
  recipientRole!: NotificationRole | null;

  @Column({ type: 'enum', enum: NOTIFICATION_TYPES })
  type!: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'varchar', length: 1000 })
  message!: string;

  // Đường dẫn frontend để bấm vào xem chi tiết, ví dụ /my-orders hoặc /admin/orders.
  @Column({ type: 'varchar', length: 500, nullable: true })
  link!: string | null;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}

export interface Notification {
  id: string;
  recipientId: string | null;
  recipientRole: NotificationRole | null;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export function toNotification(entity: NotificationEntity): Notification {
  return {
    id: entity.id,
    recipientId: entity.recipientId,
    recipientRole: entity.recipientRole,
    type: entity.type,
    title: entity.title,
    message: entity.message,
    link: entity.link,
    isRead: entity.isRead,
    createdAt: entity.createdAt.toISOString(),
  };
}
