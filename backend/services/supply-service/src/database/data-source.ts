import { mysqlOptions } from '../../../../shared/mysql';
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

export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'Thiếu DATABASE_URL cho supply-service. Sao chép backend/services/supply-service/.env.example sang .env.',
    );
  }
  return {
    type: 'mysql',
    ...mysqlOptions(url),
    entities: supplyEntities,
    migrations: supplyMigrations,
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    charset: 'utf8mb4',

    extra: { timezone: 'Z' },
  };
}

const dataSource = new DataSource(buildDataSourceOptions());

export default dataSource;
