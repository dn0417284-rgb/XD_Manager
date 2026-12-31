import { BadRequestException } from "@nestjs/common";

export interface CreateProductReviewInput {
  rating: number;
  comment: string | null;
}

export function parseProductId(value: string) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(value))
    throw new BadRequestException("Mã sản phẩm không hợp lệ.");
  return value;
}

export function parseCreateProductReview(
  value: unknown,
): CreateProductReviewInput {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new BadRequestException("Nội dung đánh giá không hợp lệ.");
  const input = value as Record<string, unknown>;
  if (
    Object.keys(input).some((key) => !["rating", "comment"].includes(key)) ||
    !Number.isInteger(input.rating) ||
    (input.rating as number) < 1 ||
    (input.rating as number) > 5
  )
    throw new BadRequestException("Số sao phải là số nguyên từ 1 đến 5.");
  let comment: string | null = null;
  if (input.comment !== undefined && input.comment !== null) {
    if (typeof input.comment !== "string" || input.comment.trim().length > 1000)
      throw new BadRequestException("Nhận xét tối đa 1.000 ký tự.");
    comment = input.comment.trim() || null;
  }
  return { rating: input.rating as number, comment };
}
