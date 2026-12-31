import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogAccessGuard } from '../../auth/catalog-access.guard';
import { CategoryEntity } from '../categories/categories.entity';
import { ProductEntity } from './products.entity';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProductEntity, CategoryEntity])],
  controllers: [ProductsController],
  providers: [ProductsService, CatalogAccessGuard],
})
export class ProductsModule {}
