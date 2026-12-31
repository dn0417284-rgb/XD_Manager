import { BadRequestException } from "@nestjs/common";

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

export interface CategoryInput {
  id?: string;
  name?: string;
}

export function parseCategoryInput(
  body: unknown,
  partial = false,
): CategoryInput {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new BadRequestException("Thông tin danh mục không hợp lệ.");
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["id", "name"].includes(key)))
    throw new BadRequestException("Danh mục chứa trường không được hỗ trợ.");
  if (!partial && (!("id" in input) || !("name" in input)))
    throw new BadRequestException("Cần nhập mã và tên danh mục.");
  if (partial && Object.keys(input).length === 0)
    throw new BadRequestException("Cần nhập tên danh mục để cập nhật.");

  const result: CategoryInput = {};
  if ("id" in input) {
    if (typeof input.id !== "string" || !ID_PATTERN.test(input.id.trim()))
      throw new BadRequestException(
        "Mã danh mục chỉ gồm tối đa 32 ký tự chữ, số, gạch ngang hoặc gạch dưới.",
      );
    result.id = input.id.trim();
  }
  if ("name" in input) {
    if (
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.trim().length > 120
    )
      throw new BadRequestException(
        "Tên danh mục không được để trống và tối đa 120 ký tự.",
      );
    result.name = input.name.trim();
  }
  return result;
}
