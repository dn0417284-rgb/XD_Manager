import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SalesAccessGuard } from '../../auth/sales-access.guard';
import { CartController } from './cart.controller';
import { CartItemEntity } from './cart.entity';
import { CartService } from './cart.service';

@Module({
  imports: [TypeOrmModule.forFeature([CartItemEntity])],
  controllers: [CartController],
  providers: [CartService, SalesAccessGuard],
})
export class CartModule {}
