import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { CategoryEntity } from "../categories/categories.entity";
import type { ProductInput } from "./products.dto";
import { ProductEntity, toProduct, type Product } from "./products.entity";

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly products: Repository<ProductEntity>,
    @InjectRepository(CategoryEntity)
    private readonly categories: Repository<CategoryEntity>,
  ) {}

  async list(): Promise<Product[]> {
    const rows = await this.products.find({
      relations: { categoryEntity: true },
      order: { name: "ASC", id: "ASC" },
    });
    return rows.map(toProduct);
  }

  async findOne(id: string): Promise<Product> {
    const row = await this.products.findOne({
      where: { id },
      relations: { categoryEntity: true },
    });
    if (!row)
      throw new NotFoundException(`Không tìm thấy sản phẩm có mã ${id}.`);
    return toProduct(row);
  }

  // Gợi ý nhanh cho thanh tìm kiếm: khớp tên sản phẩm hoặc mã SKU, ưu tiên khớp từ đầu, tối đa `limit` kết quả.
  async suggest(query: string, limit = 8): Promise<Product[]> {
    const term = (query ?? "").trim().toLocaleLowerCase("vi");
    if (!term) return [];
    const rows = await this.products.find({
      relations: { categoryEntity: true },
    });
    const prefixRank = (row: ProductEntity) =>
      row.name.toLocaleLowerCase("vi").startsWith(term) ||
      row.id.toLocaleLowerCase("vi").startsWith(term)
        ? 0
        : 1;
    return rows
      .filter(
        (row) =>
          row.name.toLocaleLowerCase("vi").includes(term) ||
          row.id.toLocaleLowerCase("vi").includes(term),
      )
      .sort(
        (a, b) =>
          prefixRank(a) - prefixRank(b) ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id),
      )
      .slice(0, limit)
      .map(toProduct);
  }

  async create(input: ProductInput): Promise<Product> {
    const id = input.id!;
    if (await this.products.exist({ where: { id } }))
      throw new ConflictException(`Mã sản phẩm ${id} đã tồn tại.`);
    const categoryEntity = await this.requireCategory(input.categoryId!);
    const entity = this.products.create({
      id,
      name: input.name!,
      categoryId: input.categoryId!,
      unit: input.unit!,
      price: String(input.price!),
      brand: input.brand ?? null,
      specification: input.specification ?? null,
      categoryEntity,
    });
    return toProduct(await this.products.save(entity));
  }

  async update(id: string, input: ProductInput): Promise<Product> {
    if ("id" in input)
      throw new ConflictException("Không thể đổi mã sản phẩm sau khi tạo.");
    const entity = await this.products.findOne({
      where: { id },
      relations: { categoryEntity: true },
    });
    if (!entity)
      throw new NotFoundException(`Không tìm thấy sản phẩm có mã ${id}.`);
    if (input.categoryId)
      entity.categoryEntity = await this.requireCategory(input.categoryId);
    Object.assign(
      entity,
      input.price === undefined
        ? input
        : { ...input, price: String(input.price) },
    );
    return toProduct(await this.products.save(entity));
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const entity = await this.products.findOneBy({ id });
    if (!entity)
      throw new NotFoundException(`Không tìm thấy sản phẩm có mã ${id}.`);
    await this.products.remove(entity);
    return { id, deleted: true };
  }

  private async requireCategory(id: string): Promise<CategoryEntity> {
    const category = await this.categories.findOneBy({ id });
    if (!category)
      throw new NotFoundException(`Không tìm thấy danh mục ${id}.`);
    return category;
  }
}
