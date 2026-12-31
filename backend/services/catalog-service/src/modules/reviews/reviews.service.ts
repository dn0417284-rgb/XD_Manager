import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { QueryFailedError, Repository } from "typeorm";
import { internalAuthHeaders } from "../../../../../shared/internal-auth";
import {
  serviceFetch,
  serviceOrigin,
} from "../../../../../shared/service-http";
import { ProductEntity } from "../products/products.entity";
import type { CreateProductReviewInput } from "./reviews.dto";
import { ProductReviewEntity, toProductReview } from "./review.entity";

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(ProductReviewEntity)
    private readonly reviews: Repository<ProductReviewEntity>,
    @InjectRepository(ProductEntity)
    private readonly products: Repository<ProductEntity>,
  ) {}

  async list(productId: string) {
    await this.requireProduct(productId);
    const rows = await this.reviews.find({
      where: { productId },
      order: { createdAt: "DESC", id: "DESC" },
    });
    const summary = await this.reviews
      .createQueryBuilder("review")
      .select("AVG(review.rating)", "averageRating")
      .addSelect("COUNT(review.id)", "reviewCount")
      .where("review.productId = :productId", { productId })
      .getRawOne<{
        averageRating: string | number | null;
        reviewCount: string | number;
      }>();
    const averageRating = Number(summary?.averageRating ?? 0);
    return {
      reviews: rows.map(toProductReview),
      averageRating: Number.isFinite(averageRating)
        ? Math.round(averageRating * 10) / 10
        : 0,
      reviewCount: Number(summary?.reviewCount ?? 0),
    };
  }

  async eligibility(productId: string, userId: string) {
    await this.requireProduct(productId);
    const existing = await this.reviews.findOneBy({ productId, userId });
    const canReview = !existing && await this.salesSaysEligible(productId, userId);
    return {
      review: existing ? toProductReview(existing) : null,
      canReview,
      eligible: canReview,
      reviewed: !!existing,
    };
  }

  async create(
    productId: string,
    userId: string,
    input: CreateProductReviewInput,
  ) {
    await this.requireProduct(productId);
    if (!(await this.salesSaysEligible(productId, userId)))
      throw new ForbiddenException(
        "Chỉ khách đã nhận hàng thành công mới được đánh giá sản phẩm.",
      );
    if (await this.reviews.exist({ where: { productId, userId } }))
      throw new ConflictException("Bạn đã đánh giá sản phẩm này.");
    try {
      const review = this.reviews.create({
        id: randomUUID(),
        productId,
        userId,
        rating: input.rating,
        comment: input.comment,
      });
      return toProductReview(await this.reviews.save(review));
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        typeof error.driverError === "object" &&
        error.driverError !== null &&
        "code" in error.driverError &&
        error.driverError.code === "ER_DUP_ENTRY"
      )
        throw new ConflictException("Bạn đã đánh giá sản phẩm này.");
      throw error;
    }
  }

  private async requireProduct(productId: string) {
    if (!(await this.products.exist({ where: { id: productId } })))
      throw new NotFoundException("Không tìm thấy sản phẩm.");
  }

  private async salesSaysEligible(
    productId: string,
    userId: string,
  ): Promise<boolean> {
    const headers = internalAuthHeaders();
    if (!headers["x-internal-secret"])
      throw new ServiceUnavailableException(
        "Catalog chưa cấu hình xác thực nội bộ để kiểm tra điều kiện đánh giá.",
      );
    let response: Response;
    try {
      response = await serviceFetch(
        new URL(
          `/internal/v1/customers/${encodeURIComponent(userId)}/products/${encodeURIComponent(productId)}/review-eligibility`,
          serviceOrigin("sales", 3004),
        ),
        { headers },
      );
    } catch {
      throw new BadGatewayException(
        "Không kết nối được Sales để xác minh đơn hàng đã nhận.",
      );
    }
    if (!response.ok)
      throw new BadGatewayException(
        "Sales chưa thể xác minh điều kiện đánh giá.",
      );
    const result = (await response.json()) as { eligible?: unknown };
    return result?.eligible === true;
  }
}
