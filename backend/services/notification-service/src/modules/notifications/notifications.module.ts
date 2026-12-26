import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationAccessGuard } from '../../auth/notification-access.guard';
import { InternalSecretGuard } from '../../auth/internal-secret.guard';
import { InternalNotificationsController } from './internal-notifications.controller';
import { NotificationEntity } from './notification.entity';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [TypeOrmModule.forFeature([NotificationEntity])],
  controllers: [NotificationsController, InternalNotificationsController],
  providers: [NotificationsService, NotificationAccessGuard, InternalSecretGuard],
})
export class NotificationsModule {}
