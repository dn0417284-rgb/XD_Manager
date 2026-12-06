import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { AuditLogEntity } from '../infrastructure/entities/audit-log.entity';
import { IdempotencyKeyEntity } from '../infrastructure/entities/idempotency-key.entity';
import { InboxMessageEntity } from '../infrastructure/entities/inbox-message.entity';
import { OutboxMessageEntity } from '../infrastructure/entities/outbox-message.entity';
import {
  StockBalanceEntity,
  StockMovementEntity,
  StockOperationEntity,
} from '../modules/stock/stock.entity';
import { ReservationEntity, ReservationItemEntity } from '../modules/reservations/reservations.entity';
import {
  InventoryLockEntity,
  StockAdjustmentEntity,
  StockCountEntity,
  StockCountItemEntity,
} from '../modules/counts/counts.entity';

/** Danh sách entity của schema xd_inventory (nghiệp vụ + hạ tầng). */
export const inventoryEntities = [
  StockBalanceEntity,
  StockMovementEntity,
  StockOperationEntity,
  ReservationEntity,
  ReservationItemEntity,
  StockCountEntity,
  StockCountItemEntity,
  StockAdjustmentEntity,
  InventoryLockEntity,
  OutboxMessageEntity,
  InboxMessageEntity,
  IdempotencyKeyEntity,
  AuditLogEntity,
];

export const inventoryMigrations = [`${__dirname}/migrations/*{.ts,.js}`];

/**
 * Tùy chọn kết nối dùng chung cho cả Nest (TypeOrmModule) và migration CLI.
 * `synchronize=false` — schema chỉ thay đổi qua migration.
 */
export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'Thiếu DATABASE_URL cho inventory-service. Sao chép backend/services/inventory-service/.env.example sang .env.',
    );
  }
  return {
    type: 'mysql',
    url,
    entities: inventoryEntities,
    migrations: inventoryMigrations,
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    charset: 'utf8mb4',
    // mysql2: ghi/đọc DATETIME theo UTC để nhất quán quy ước DATETIME(3) UTC.
    extra: { timezone: 'Z', connectionLimit: 10 },
  };
}

const dataSource = new DataSource(buildDataSourceOptions());

export default dataSource;
