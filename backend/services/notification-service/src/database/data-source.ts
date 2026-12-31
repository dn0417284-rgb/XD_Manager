import { mysqlOptions } from '../../../../shared/mysql';
import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { NotificationEntity } from '../modules/notifications/notification.entity';

export const notificationEntities = [NotificationEntity];
export const notificationMigrations = [`${__dirname}/migrations/*{.ts,.js}`];

export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'Thiếu DATABASE_URL cho notification-service. Sao chép backend/services/notification-service/.env.example sang .env.',
    );
  }
  return {
    type: 'mysql',
    ...mysqlOptions(url),
    entities: notificationEntities,
    migrations: notificationMigrations,
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    charset: 'utf8mb4',
    extra: { timezone: 'Z' },
  };
}

export default new DataSource(buildDataSourceOptions());
