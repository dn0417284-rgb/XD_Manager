import { Module } from "@nestjs/common";
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { HealthModule } from '../../../shared/health/health.module';
import { buildDataSourceOptions } from './database/data-source';
import { CategoriesModule } from "./modules/categories/categories.module";
import { DemandsModule } from "./modules/demands/demands.module";
import { ProductsModule } from "./modules/products/products.module";
import { ReviewsModule } from './modules/reviews/reviews.module';

@Module({ imports: [
  TypeOrmModule.forRootAsync({ useFactory: (): TypeOrmModuleOptions => ({
    ...buildDataSourceOptions(), autoLoadEntities: true,
  }) as TypeOrmModuleOptions }),
  HealthModule,
  CategoriesModule,
  ProductsModule,
  ReviewsModule,
  DemandsModule,
] })
export class AppModule {}
