import { BadGatewayException, BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';
import type { CreateOrderDto } from './orders.dto';
import { OrderEntity } from './orders.entity';
import { OrderItemEntity } from './order-item.entity';
import { OrderStatusHistoryEntity } from './order-status-history.entity';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity)
    private readonly orderRepo: Repository<OrderEntity>,
    @InjectRepository(OrderItemEntity)
    private readonly orderItemRepo: Repository<OrderItemEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async list() {
    return this.orderRepo.find({
      relations: { items: true },
      order: { createdAt: 'DESC' },
    });
  }

  async find(id: string) {
    const order = await this.orderRepo.findOne({
      where: [{ id }, { code: id }],
      relations: { items: true },
    });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    return order;
  }

  async create(input: CreateOrderDto): Promise<OrderEntity> {
    const response = await serviceFetch(new URL('/products', serviceOrigin('catalog', 3002)));
    if (!response.ok) throw new BadGatewayException('Không lấy được giá sản phẩm.');
    const products = (await response.json()) as {
      id: string;
      sku?: string;
      name: string;
      unit?: string;
      price: number;
    }[];

    const orderId = randomUUID();
    let goodsSubtotal = 0n;

    const itemEntities = input.items.map(({ productId, quantity }) => {
      const product = products.find((entry) => entry.id === productId);
      if (!product) throw new BadRequestException(`Sản phẩm ${productId} không tồn tại.`);
      const unitPrice = BigInt(Math.round(Number(product.price)));
      const qtyInt = BigInt(Math.round(quantity));
      const lineTotal = unitPrice * qtyInt;
      goodsSubtotal += lineTotal;

      return this.orderItemRepo.create({
        id: randomUUID(),
        orderId,
        productId: product.id,
        skuSnapshot: product.sku ?? product.id,
        nameSnapshot: product.name,
        unitSnapshot: product.unit ?? 'Đơn vị',
        quantity: quantity.toFixed(3),
        listUnitPrice: unitPrice.toString(),
        saleUnitPrice: unitPrice.toString(),
        isPromotedItem: false,
        productDiscount: '0',
        allocatedCouponDiscount: '0',
        linePayable: lineTotal.toString(),
      });
    });

    const code = `ORD-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${orderId.slice(0, 4).toUpperCase()}`;

    return this.dataSource.transaction(async (manager) => {
      const order = manager.create(OrderEntity, {
        id: orderId,
        code,
        quoteId: randomUUID(),
        customerId: 'cust-1111-1111-1111-111111111111',
        status: 'AWAITING_CONFIRMATION',
        paymentMethod: 'COD',
        goodsSubtotal: goodsSubtotal.toString(),
        productDiscountTotal: '0',
        couponDiscountTotal: '0',
        shippingFee: '0',
        grandTotal: goodsSubtotal.toString(),
        recipientSnapshot: { recipient: 'Khách hàng mẫu', phone: '0905000000' },
        confirmationDeadline: new Date(Date.now() + 24 * 60 * 60 * 1000),
        items: itemEntities,
      });

      const savedOrder = await manager.save(OrderEntity, order);

      await manager.save(
        OrderStatusHistoryEntity,
        manager.create(OrderStatusHistoryEntity, {
          id: randomUUID(),
          orderId: savedOrder.id,
          fromStatus: null,
          toStatus: savedOrder.status,
          actorId: savedOrder.customerId,
          source: 'CUSTOMER',
          reason: 'Tạo đơn hàng mới',
        }),
      );

      return savedOrder;
    });
  }
}