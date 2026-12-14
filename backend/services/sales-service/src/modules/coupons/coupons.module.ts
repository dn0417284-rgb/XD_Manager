import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CouponCustomerCounterEntity } from './coupon-customer-counter.entity';
import { CouponUsageEntity } from './coupon-usage.entity';
import { CouponEntity } from './coupon.entity';
import { CouponsController } from './coupons.controller';
import { CouponsService } from './coupons.service';
import { OwnerGuard } from './owner.guard';

@Module({
  imports: [TypeOrmModule.forFeature([CouponEntity, CouponUsageEntity, CouponCustomerCounterEntity])],
  controllers: [CouponsController],
  providers: [CouponsService, OwnerGuard],
  exports: [CouponsService],
})
export class CouponsModule {}
