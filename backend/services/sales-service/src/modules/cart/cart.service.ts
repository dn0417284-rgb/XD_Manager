import {
  BadGatewayException, BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CartItemEntity } from './cart-item.entity';
import { MAX_LINES, type PutCartItemDto } from './cart.dto';
import { CartEntity } from './cart.entity';
import { fetchCatalogProducts } from './catalog.client';
import { formatMilli, multiplyQtyAndPrice, toMilli } from './money-math.util';

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(CartEntity)
    private readonly cartRepo: Repository<CartEntity>,
    @InjectRepository(CartItemEntity)
    private readonly itemRepo: Repository<CartItemEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async get(customerId: string) {
    const cart = await this.cartRepo.findOneBy({ customerId });
    const items = await this.itemRepo.find({ where: { customerId }, order: { createdAt: 'ASC' } });
    const products = items.length ? await fetchCatalogProducts() : [];

    let subtotal: bigint | null = 0n;
    const lines = items.map((item) => {
      const product = products?.find((entry) => entry.id === item.productId);
      const available = Boolean(product?.sellable);
      const lineTotal = product?.sellable
        ? multiplyQtyAndPrice(item.quantity, product.salePrice)
        : null;
      // Món ngừng bán không tính vào tạm tính; catalog lỗi thì không đoán tổng.
      if (subtotal !== null) subtotal = products === null ? null : subtotal + (lineTotal ?? 0n);
      return {
        productId: item.productId,
        quantity: item.quantity,
        version: item.version,
        available,
        sku: product?.sku ?? null,
        name: product?.name ?? null,
        unit: product?.unit ?? null,
        listUnitPrice: product?.listPrice ?? null,
        saleUnitPrice: product?.salePrice ?? null,
        lineTotal: lineTotal?.toString() ?? null,
      };
    });

    return {
      id: cart?.id ?? null,
      version: cart?.version ?? null,
      items: lines,
      subtotal: (subtotal as bigint | null)?.toString() ?? null,
    };
  }

  /** PUT: đặt số lượng (không cộng dồn), chưa có thì thêm mới. */
  async putItem(customerId: string, productId: string, input: PutCartItemDto) {
    const products = await fetchCatalogProducts();
    if (!products) throw new BadGatewayException('Không lấy được thông tin sản phẩm.');
    const product = products.find((entry) => entry.id === productId);
    if (!product?.sellable) throw new BadRequestException('Sản phẩm không tồn tại hoặc đã ngừng bán.');

    const milli = BigInt(Math.round(input.quantity * 1000));
    const quantity = formatMilli(milli);
    if (product.quantityStep && milli % toMilli(product.quantityStep) !== 0n) {
      throw new BadRequestException(`Số lượng phải là bội số của ${product.quantityStep}.`);
    }

    await this.change(customerId, async (manager, cart) => {
      const item = await manager.findOneBy(CartItemEntity, { customerId, productId });
      if (input.expectedVersion !== undefined && input.expectedVersion !== item?.version) {
        throw new ConflictException({ code: 'VERSION_CONFLICT', message: 'Giỏ hàng đã thay đổi, vui lòng tải lại.' });
      }
      if (item) {
        await manager.update(CartItemEntity, { id: item.id }, { quantity, version: item.version + 1 });
        return;
      }
      if ((await manager.countBy(CartItemEntity, { customerId })) >= MAX_LINES) {
        throw new BadRequestException(`Giỏ hàng tối đa ${MAX_LINES} mặt hàng.`);
      }
      await manager.insert(CartItemEntity, {
        id: randomUUID(), cartId: cart.id, customerId, productId, quantity,
      });
    });
    return this.get(customerId);
  }

  async removeItem(customerId: string, productId: string) {
    await this.change(customerId, async (manager) => {
      const result = await manager.delete(CartItemEntity, { customerId, productId });
      if (!result.affected) throw new NotFoundException('Sản phẩm không có trong giỏ.');
    });
    return this.get(customerId);
  }

  /** Mọi thay đổi đều khóa dòng cart để các request cùng khách chạy lần lượt. */
  private async change(
    customerId: string,
    work: (manager: EntityManager, cart: CartEntity) => Promise<void>,
  ) {
    // Tạo giỏ ngoài transaction để tránh deadlock khi INSERT IGNORE đồng thời.
    await this.cartRepo.createQueryBuilder()
      .insert()
      .values({ id: randomUUID(), customerId })
      .orIgnore()
      .updateEntity(false)
      .execute();

    await this.dataSource.transaction(async (manager) => {
      const cart = await manager.findOneOrFail(CartEntity, {
        where: { customerId },
        lock: { mode: 'pessimistic_write' },
      });
      await work(manager, cart);
      await manager.increment(CartEntity, { id: cart.id }, 'version', 1);
    });
  }
}
