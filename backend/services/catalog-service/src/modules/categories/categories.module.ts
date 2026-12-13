import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogAccessGuard } from '../../auth/catalog-access.guard';
import { ProductEntity } from '../products/products.entity';
import { CategoryEntity } from './categories.entity';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';

@Module({
  imports: [TypeOrmModule.forFeature([CategoryEntity, ProductEntity])],
  controllers: [CategoriesController],
  providers: [CategoriesService, CatalogAccessGuard],
})
export class CategoriesModule {}
