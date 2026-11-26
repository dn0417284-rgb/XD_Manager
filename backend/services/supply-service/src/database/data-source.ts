import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { AuditLogEntity } from '../infrastructure/entities/audit-log.entity';
import { IdempotencyKeyEntity } from '../infrastructure/entities/idempotency-key.entity';
import { InboxMessageEntity } from '../infrastructure/entities/inbox-message.entity';
import { OutboxMessageEntity } from '../infrastructure/entities/outbox-message.entity';
import { ReceiptEntity, ReceiptItemEntity } from '../modules/receipts/receipts.entity';
import {
  SupplierEntity,
  SupplierProductEntity,
} from '../modules/suppliers/suppliers.entity';

/** Danh sách entity của schema xd_supply (nghiệp vụ + hạ tầng). */
export const supplyEntities = [
  SupplierEntity,
  SupplierProductEntity,
  ReceiptEntity,
  ReceiptItemEntity,
  OutboxMessageEntity,
  InboxMessageEntity,
  IdempotencyKeyEntity,
  AuditLogEntity,
];

export const supplyMigrations = [`${__dirname}/migrations/*{.ts,.js}`];

/**
 * Tùy chọn kết nối dùng chung cho cả Nest (TypeOrmModule) và migration CLI.
 * `synchronize=false` — schema chỉ thay đổi qua migration.
 */
export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'Thiếu DATABASE_URL cho supply-service. Sao chép backend/services/supply-service/.env.example sang .env.',
    );
  }
  return {
    type: 'mysql',
    url,
    entities: supplyEntities,
    migrations: supplyMigrations,
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    charset: 'utf8mb4',
    // mysql2: ghi/đọc DATETIME theo UTC để nhất quán quy ước DATETIME(3) UTC.
    extra: { timezone: 'Z', connectionLimit: 10 },
  };
}

const dataSource = new DataSource(buildDataSourceOptions());

export default dataSource;
