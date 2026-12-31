import { Module } from '@nestjs/common';
import { HealthModule } from '../../../shared/health/health.module';
import { NotificationDatabaseModule } from './database/notification-database.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
  imports: [HealthModule, NotificationDatabaseModule, NotificationsModule],
})
export class AppModule {}
