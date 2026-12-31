import { mysqlOptions } from '../../../../shared/mysql';
import "reflect-metadata";
import { DataSource, type DataSourceOptions } from "typeorm";
import { CartItemEntity } from "../modules/cart/cart.entity";
import { OrderEntity, OrderItemEntity } from "../modules/orders/orders.entity";

export const salesEntities = [OrderEntity, OrderItemEntity, CartItemEntity];
export const salesMigrations = [`${__dirname}/migrations/*{.ts,.js}`];

export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Thiếu DATABASE_URL cho sales-service. Sao chép backend/services/sales-service/.env.example sang .env.",
    );
  }
  return {
    type: "mysql",
    ...mysqlOptions(url),
    entities: salesEntities,
    migrations: salesMigrations,
    migrationsTableName: "typeorm_migrations",
    synchronize: false,
    charset: "utf8mb4",
    extra: { timezone: "Z" },
  };
}

export default new DataSource(buildDataSourceOptions());
