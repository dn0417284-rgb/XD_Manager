import { BadRequestException } from "@nestjs/common";

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

export interface ProductInput {
  id?: string;
  name?: string;
  categoryId?: string;
  unit?: string;
  price?: number;
  brand?: string | null;
  specification?: string | null;
}

export function parseProductInput(
  body: unknown,
  partial = false,
): ProductInput {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new BadRequestException("Thông tin sản phẩm không hợp lệ.");
  }
  const input = body as Record<string, unknown>;
  const allowed = [
    "id",
    "name",
    "categoryId",
    "unit",
    "price",
    "brand",
    "specification",
  ];
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new BadRequestException("Sản phẩm chứa trường không được hỗ trợ.");
  }
  if (
    !partial &&
    ["id", "name", "categoryId", "unit", "price"].some((key) => !(key in input))
  ) {
    throw new BadRequestException(
      "Cần nhập mã, tên, danh mục, đơn vị và giá sản phẩm.",
    );
  }
  if (partial && Object.keys(input).length === 0) {
    throw new BadRequestException(
      "Cần cung cấp ít nhất một trường để cập nhật.",
    );
  }

  const result: ProductInput = {};
  if ("id" in input) {
    if (typeof input.id !== "string" || !ID_PATTERN.test(input.id.trim()))
      throw new BadRequestException(
        "Mã sản phẩm chỉ gồm tối đa 32 ký tự chữ, số, gạch ngang hoặc gạch dưới.",
      );
    result.id = input.id.trim();
  }
  if ("name" in input)
    result.name = requiredText(input.name, "Tên sản phẩm", 255);
  if ("categoryId" in input) {
    if (
      typeof input.categoryId !== "string" ||
      !ID_PATTERN.test(input.categoryId.trim())
    )
      throw new BadRequestException("Mã danh mục không hợp lệ.");
    result.categoryId = input.categoryId.trim();
  }
  if ("unit" in input) result.unit = requiredText(input.unit, "Đơn vị", 32);
  if ("price" in input) {
    if (
      typeof input.price !== "number" ||
      !Number.isSafeInteger(input.price) ||
      input.price < 0 ||
      input.price > 999_999_999_999_999
    ) {
      throw new BadRequestException(
        "Giá sản phẩm phải là số nguyên không âm trong giới hạn hỗ trợ.",
      );
    }
    result.price = input.price;
  }
  if ("brand" in input)
    result.brand = optionalText(input.brand, "Thương hiệu", 120);
  if ("specification" in input)
    result.specification = optionalText(input.specification, "Quy cách", 500);
  return result;
}

function requiredText(
  value: unknown,
  label: string,
  maxLength: number,
): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new BadRequestException(
      `${label} không được để trống và tối đa ${maxLength} ký tự.`,
    );
  }
  return value.trim();
}

function optionalText(
  value: unknown,
  label: string,
  maxLength: number,
): string | null {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new BadRequestException(`${label} tối đa ${maxLength} ký tự.`);
  }
  return value.trim() || null;
}
