import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerReviewGuard } from '../../auth/customer-review.guard';
import { ProductEntity } from '../products/products.entity';
import { ProductReviewEntity } from './review.entity';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProductReviewEntity, ProductEntity])],
  controllers: [ReviewsController],
  providers: [ReviewsService, CustomerReviewGuard],
})
export class ReviewsModule {}
