import { mysqlOptions } from '../../../../shared/mysql';
import "reflect-metadata";
import { DataSource, type DataSourceOptions } from "typeorm";
import {
  ShipmentEntity,
  ShipmentStatusHistoryEntity,
} from "../modules/shipments/shipments.entity";

export const shippingEntities = [ShipmentEntity, ShipmentStatusHistoryEntity];
export const shippingMigrations = [`${__dirname}/migrations/*{.ts,.js}`];

export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Thiếu DATABASE_URL cho shipping-service. Sao chép backend/services/shipping-service/.env.example sang .env.",
    );
  }
  return {
    type: "mysql",
    ...mysqlOptions(url),
    entities: shippingEntities,
    migrations: shippingMigrations,
    migrationsTableName: "typeorm_migrations",
    synchronize: false,
    charset: "utf8mb4",
    extra: { timezone: "Z" },
  };
}

export default new DataSource(buildDataSourceOptions());
