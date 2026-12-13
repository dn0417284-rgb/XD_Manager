import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { CustomerReviewGuard, type ReviewRequest } from '../../auth/customer-review.guard';
import { parseCreateProductReview, parseProductId } from './reviews.dto';
import { ReviewsService } from './reviews.service';

@Controller('products/:productId/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  list(@Param('productId') productId: string) {
    return this.reviews.list(parseProductId(productId));
  }

  @Get('me')
  @UseGuards(CustomerReviewGuard)
  eligibility(@Param('productId') productId: string, @Req() request: ReviewRequest) {
    return this.reviews.eligibility(parseProductId(productId), request.reviewIdentity!.userId);
  }

  @Post()
  @UseGuards(CustomerReviewGuard)
  create(@Param('productId') productId: string, @Body() body: unknown, @Req() request: ReviewRequest) {
    return this.reviews.create(parseProductId(productId), request.reviewIdentity!.userId, parseCreateProductReview(body));
  }
}
