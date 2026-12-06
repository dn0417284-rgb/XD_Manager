
import { Controller, Get, Param } from '@nestjs/common';
import type { Product } from './products.entity';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  list(): Product[] {
    return this.service.list();
  }

  @Get(':id')
  findOne(@Param('id') id: string): Product {
    return this.service.findOne(id);
  }
}
