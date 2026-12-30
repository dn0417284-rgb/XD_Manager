import { mysqlOptions } from '../../../../shared/mysql';
import "reflect-metadata";
import { DataSource, type DataSourceOptions } from "typeorm";
import { CategoryEntity } from "../modules/categories/categories.entity";
import { ProductDemandEntity } from "../modules/demands/product-demand.entity";
import { ProductEntity } from "../modules/products/products.entity";
import { ProductReviewEntity } from "../modules/reviews/review.entity";

export const catalogEntities = [CategoryEntity, ProductEntity, ProductReviewEntity, ProductDemandEntity];
export const catalogMigrations = [`${__dirname}/migrations/*{.ts,.js}`];

export function buildDataSourceOptions(): DataSourceOptions {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Thiếu DATABASE_URL cho catalog-service. Sao chép backend/services/catalog-service/.env.example sang .env.",
    );
  }
  return {
    type: "mysql",
    ...mysqlOptions(url),
    entities: catalogEntities,
    migrations: catalogMigrations,
    migrationsTableName: "typeorm_migrations",
    synchronize: false,
    charset: "utf8mb4",
    extra: { timezone: "Z" },
  };
}

export default new DataSource(buildDataSourceOptions());
