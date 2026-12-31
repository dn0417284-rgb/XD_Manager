import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomUUID } from "node:crypto";
import { QueryFailedError, Repository } from "typeorm";
import {
  ProductDemandEntity,
  toProductDemand,
  type ProductDemand,
} from "./product-demand.entity";

function duplicateKey(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    typeof error.driverError === "object" &&
    error.driverError !== null &&
    "code" in error.driverError &&
    error.driverError.code === "ER_DUP_ENTRY"
  );
}

@Injectable()
export class DemandsService {
  constructor(
    @InjectRepository(ProductDemandEntity)
    private readonly demands: Repository<ProductDemandEntity>,
  ) {}

  // Ghi nhận nhu cầu tìm kiếm: tăng bộ đếm nếu từ khóa đã có, ngược lại tạo mới.
  async record(keywordValue: unknown, userId?: string): Promise<ProductDemand> {
    const keyword = this.normalize(keywordValue);
    const existing = await this.demands.findOne({ where: { keyword } });
    if (existing) {
      existing.searchCount += 1;
      if (userId) existing.lastUserId = userId;
      return toProductDemand(await this.demands.save(existing));
    }
    const entity = this.demands.create({
      id: randomUUID(),
      keyword,
      searchCount: 1,
      lastUserId: userId ?? null,
    });
    try {
      return toProductDemand(await this.demands.save(entity));
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      const raced = await this.demands.findOne({ where: { keyword } });
      if (!raced) throw error;
      raced.searchCount += 1;
      if (userId) raced.lastUserId = userId;
      return toProductDemand(await this.demands.save(raced));
    }
  }

  async list(limit = 100): Promise<ProductDemand[]> {
    const take = Math.min(Math.max(limit, 1), 500);
    const rows = await this.demands.find({
      order: { searchCount: "DESC", updatedAt: "DESC" },
      take,
    });
    return rows.map(toProductDemand);
  }

  private normalize(value: unknown): string {
    if (typeof value !== "string")
      throw new BadRequestException("Từ khóa tìm kiếm không hợp lệ.");
    const keyword = value.trim().replace(/\s+/g, " ");
    if (!keyword || keyword.length > 255)
      throw new BadRequestException("Từ khóa phải có từ 1 đến 255 ký tự.");
    return keyword;
  }
}
