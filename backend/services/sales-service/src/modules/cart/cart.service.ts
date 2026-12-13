import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';
import { CartItemEntity, type CartItem, type CartProduct } from './cart.entity';

@Injectable()
export class CartService {
  constructor(@InjectRepository(CartItemEntity) private readonly items: Repository<CartItemEntity>) {}

  async list(userId: string) {
    const rows = await this.items.find({ where: { userId }, order: { updatedAt: 'DESC', productId: 'ASC' } });
    if (!rows.length) return { items: [], count: 0, total: 0 };
    const response = await serviceFetch(new URL('/products', serviceOrigin('catalog', 3002)));
    if (!response.ok) throw new BadGatewayException('Không lấy được thông tin sản phẩm trong giỏ hàng.');
    let payload: unknown;
    try { payload = await response.json(); } catch { throw new BadGatewayException('Catalog trả về dữ liệu không hợp lệ.'); }
    if (!Array.isArray(payload)) throw new BadGatewayException('Catalog trả về dữ liệu không hợp lệ.');
    const products = payload as CartProduct[];
    const byId = new Map(products.filter(product => product && typeof product.id === 'string').map(product => [product.id, product]));
    const hydrated: CartItem[] = rows.flatMap(row => {
      const product = byId.get(row.productId);
      return product ? [{ product, quantity: row.quantity }] : [];
    });
    return {
      items: hydrated,
      count: hydrated.reduce((sum, item) => sum + item.quantity, 0),
      total: hydrated.reduce((sum, item) => sum + item.quantity * item.product.price, 0),
    };
  }

  async setItem(userId: string, productId: string, quantity: number) {
    const response = await serviceFetch(new URL(`/products/${encodeURIComponent(productId)}`, serviceOrigin('catalog', 3002)));
    if (response.status === 404) throw new NotFoundException('Không tìm thấy sản phẩm.');
    if (!response.ok) throw new BadGatewayException('Không xác minh được sản phẩm.');
    const existing = await this.items.findOneBy({ userId, productId });
    const item = existing ?? this.items.create({ userId, productId, quantity });
    item.quantity = quantity;
    await this.items.save(item);
    return { success: true, productId, quantity };
  }

  async removeItem(userId: string, productId: string) {
    await this.items.delete({ userId, productId });
    return { success: true };
  }

  async clear(userId: string) {
    await this.items.delete({ userId });
    return { success: true };
  }
}
