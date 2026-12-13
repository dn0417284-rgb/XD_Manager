import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ProductEntity } from "../products/products.entity";
import type { CategoryInput } from "./categories.dto";
import { CategoryEntity, toCategory, type Category } from "./categories.entity";

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(CategoryEntity)
    private readonly categories: Repository<CategoryEntity>,
    @InjectRepository(ProductEntity)
    private readonly products: Repository<ProductEntity>,
  ) {}

  async list(): Promise<Category[]> {
    return (
      await this.categories.find({ order: { name: "ASC", id: "ASC" } })
    ).map(toCategory);
  }

  async create(input: CategoryInput): Promise<Category> {
    const id = input.id!;
    if (await this.categories.exist({ where: { id } }))
      throw new ConflictException(`Mã danh mục ${id} đã tồn tại.`);
    return toCategory(
      await this.categories.save(
        this.categories.create({ id, name: input.name! }),
      ),
    );
  }

  async update(id: string, input: CategoryInput): Promise<Category> {
    if ("id" in input)
      throw new ConflictException("Không thể đổi mã danh mục sau khi tạo.");
    const entity = await this.categories.findOneBy({ id });
    if (!entity) throw new NotFoundException(`Không tìm thấy danh mục ${id}.`);
    Object.assign(entity, input);
    return toCategory(await this.categories.save(entity));
  }

  async remove(id: string): Promise<{ id: string; deleted: true }> {
    const entity = await this.categories.findOneBy({ id });
    if (!entity) throw new NotFoundException(`Không tìm thấy danh mục ${id}.`);
    if (await this.products.exist({ where: { categoryId: id } })) {
      throw new ConflictException(
        "Danh mục đang có sản phẩm, hãy chuyển hoặc xóa sản phẩm trước.",
      );
    }
    await this.categories.remove(entity);
    return { id, deleted: true };
  }
}
