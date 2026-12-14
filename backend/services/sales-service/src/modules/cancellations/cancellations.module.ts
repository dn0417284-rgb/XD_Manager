import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CouponsModule } from '../coupons/coupons.module';
import { OwnerGuard } from '../coupons/owner.guard';
import { CancellationRequestEntity } from './cancellation-request.entity';
import { CancellationsController } from './cancellations.controller';
import { CancellationsService } from './cancellations.service';

@Module({
  imports: [TypeOrmModule.forFeature([CancellationRequestEntity]), CouponsModule],
  controllers: [CancellationsController],
  providers: [CancellationsService, OwnerGuard],
  exports: [CancellationsService],
})
export class CancellationsModule {}
