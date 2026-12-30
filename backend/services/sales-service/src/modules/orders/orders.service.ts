import { BadGatewayException, BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';
import { PublicServiceUnavailableException } from '../../../../../shared/http-exception.filter';
import { internalAuthHeaders } from '../../../../../shared/internal-auth';
import { signGatewayIdentity } from '../../../../../shared/gateway-assertion';
import { publishNotification, shortOrderCode } from '../../../../../shared/notification-publisher';
import type { CreateOrderDto, RequestOrderReturnDto, ResolveOrderReturnDto, ReturnConditionItemDto, ShippingStatusUpdateDto } from './orders.dto';
import { OrderEntity, OrderItemEntity, toOrder, type Order, type OrderStatus } from './orders.entity';

type DeliveryAddress = { recipient: string; phone: string; addressText: string };
type PaymentDetails = { id?: string; method?: unknown; status?: unknown; expiresAt?: string };
type OrderPaymentStatus = 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';

// Giới hạn số đơn thanh toán khi nhận hàng (COD) mỗi khách được tạo trong một ngày.
const COD_DAILY_ORDER_LIMIT = 10;
const COD_DAILY_ORDER_LIMIT_MESSAGE =
  'Bạn đã đạt giới hạn tối đa 10 đơn thanh toán khi nhận hàng (COD) trong ngày. Vui lòng chọn thanh toán qua MoMo hoặc quay lại vào ngày mai.';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(OrderEntity) private readonly orders: Repository<OrderEntity>,
    @InjectRepository(OrderItemEntity) private readonly orderItems: Repository<OrderItemEntity>,
  ) {}

  async list(): Promise<Order[]> {
    const rows = await this.orders.find({ relations: { items: true }, order: { createdAt: 'DESC', id: 'DESC' } });
    const payments = await this.fetchPaymentIndex();
    return rows.map(entity => ({ ...toOrder(entity), ...payments.get(entity.id) }));
  }

  private async fetchPaymentIndex(): Promise<Map<string, { paymentMethod: 'COD' | 'MOMO'; paymentStatus: OrderPaymentStatus; paymentExpiresAt?: string }>> {
    const index = new Map<string, { paymentMethod: 'COD' | 'MOMO'; paymentStatus: OrderPaymentStatus; paymentExpiresAt?: string }>();
    try {
      const response = await serviceFetch(new URL('/payments', serviceOrigin('payment', 3009)), { headers: internalAuthHeaders() });
      if (response.ok) {
        const payload = await response.json() as { orderId?: unknown; method?: unknown; status?: unknown; expiresAt?: unknown }[];
        if (Array.isArray(payload)) for (const payment of payload) {
          if (typeof payment.orderId === 'string' && (payment.method === 'COD' || payment.method === 'MOMO') &&
              ['PENDING', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED'].includes(String(payment.status))) {
            index.set(payment.orderId, {
              paymentMethod: payment.method as 'COD' | 'MOMO',
              paymentStatus: payment.status as OrderPaymentStatus,
              ...(typeof payment.expiresAt === 'string' ? { paymentExpiresAt: payment.expiresAt } : {}),
            });
          }
        }
      }
    } catch { /* payment metadata is optional for the order list */ }
    return index;
  }

  // Đếm số đơn COD khách đã tạo trong ngày hiện tại (theo giờ máy chủ) để áp giới hạn 10 đơn COD/ngày.
  private async countTodayCodOrders(userId: string): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const rows = await this.orders.find({ where: { userId, createdAt: MoreThanOrEqual(startOfDay) } });
    if (rows.length === 0) return 0;
    const payments = await this.fetchPaymentIndex();
    return rows.filter((row) => payments.get(row.id)?.paymentMethod === 'COD').length;
  }

  // Hạn mức COD còn lại trong ngày của khách, dùng cho cảnh báo ở trang thanh toán.
  async codQuota(userId: string): Promise<{ limit: number; used: number; remaining: number }> {
    const used = await this.countTodayCodOrders(userId);
    return { limit: COD_DAILY_ORDER_LIMIT, used, remaining: Math.max(0, COD_DAILY_ORDER_LIMIT - used) };
  }

  async listMine(userId: string): Promise<Order[]> {
    const rows = await this.orders.find({
      where: { userId },
      relations: { items: true },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    const payments = await this.fetchPaymentIndex();
    return rows.map(entity => ({ ...toOrder(entity), ...payments.get(entity.id) }));
  }

  async find(id: string, userId: string, canReadAll: boolean): Promise<Order> {
    const order = await this.orders.findOne({
      where: canReadAll ? { id } : { id, userId },
      relations: { items: true },
    });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    return toOrder(order);
  }

  async canReviewProduct(userId: string, productId: string): Promise<{ eligible: boolean }> {
    const order = await this.orders.createQueryBuilder('order')
      .innerJoin('order.items', 'item', 'item.productId = :productId', { productId })
      .where('order.userId = :userId', { userId })
      .andWhere('order.status = :status', { status: 'COMPLETED' })
      .getOne();
    return { eligible: !!order };
  }

  async requestReturn(orderId: string, userId: string, input: RequestOrderReturnDto): Promise<Order> {
    const order = await this.orders.findOne({ where: { id: orderId, userId }, relations: { items: true } });
    if (!order) throw new NotFoundException('KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n hÃ ng.');
    if (order.status !== 'COMPLETED' || !order.deliveredAt) throw new ConflictException('Chá»‰ yÃªu cáº§u tráº£ hÃ ng cho Ä‘Æ¡n Ä‘Ã£ giao thÃ nh cÃ´ng.');
    if (Date.now() > order.deliveredAt.getTime() + 3 * 24 * 60 * 60 * 1000) throw new ConflictException('ÄÃ£ quÃ¡ thá»i háº¡n tráº£ hÃ ng 3 ngÃ y ká»ƒ tá»« lÃºc giao.');
    if (order.returnStatus) throw new ConflictException('ÄÆ¡n hÃ ng Ä‘Ã£ cÃ³ yÃªu cáº§u tráº£ hÃ ng.');
    const payment = await this.paymentDetails(orderId);
    if (payment.status !== 'PAID') throw new ConflictException('Chá»‰ yÃªu cáº§u tráº£ hÃ ng cho Ä‘Æ¡n Ä‘Ã£ thanh toÃ¡n.');
    if (!input.refundAccount) throw new BadRequestException('Vui lòng cung cấp ngân hàng, số tài khoản và tên chủ tài khoản để nhận tiền hoàn.');
    order.returnStatus = 'REQUESTED';
    order.returnReason = input.reason;
    order.returnRefundAccount = input.refundAccount;
    order.returnRequestedAt = new Date();
    return toOrder(await this.orders.save(order));
  }

  async listReturnRequests(): Promise<Order[]> {
    const rows = await this.orders.find({ where: [{ returnStatus: 'REQUESTED' }, { returnStatus: 'APPROVED' }, { returnStatus: 'REJECTED' }, { returnStatus: 'RECEIVED' }, { returnStatus: 'REFUNDED' }], relations: { items: true }, order: { returnRequestedAt: 'DESC' } });
    return rows.map(toOrder);
  }

  async resolveReturn(orderId: string, input: ResolveOrderReturnDto): Promise<Order> {
    const order = await this.orders.findOne({ where: { id: orderId }, relations: { items: true } });
    if (!order || !order.returnStatus) throw new NotFoundException('KhÃ´ng tÃ¬m tháº¥y yÃªu cáº§u tráº£ hÃ ng.');
    if (input.action === 'APPROVE' || input.action === 'REJECT') {
      if (order.returnStatus !== 'REQUESTED') throw new ConflictException('YÃªu cáº§u nÃ y Ä‘Ã£ Ä‘Æ°á»£c xá»­ lÃ½.');
      order.returnStatus = input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      return toOrder(await this.orders.save(order));
    }
    if (input.action === 'RECEIVED') {
      if (order.returnStatus !== 'APPROVED') throw new ConflictException('Chá»‰ nháº­n hÃ ng sau khi duyá»‡t yÃªu cáº§u tráº£.');
      await this.returnStock(orderId, input.items);
      order.returnStatus = 'RECEIVED';
      order.status = 'RETURNED';
      return toOrder(await this.orders.save(order));
    }
    if (order.returnStatus !== 'RECEIVED') throw new ConflictException('Chá»‰ hoÃ n tiá»n sau khi Ä‘Ã£ nháº­n vÃ  kiá»ƒm tra hÃ ng tráº£.');
    if (!input.refundReference) throw new BadRequestException('Cần mã tham chiếu chuyển khoản trước khi xác nhận hoàn tiền.');
    const response = await serviceFetch(new URL(`/payments/internal/v1/by-order/${encodeURIComponent(orderId)}/refund-manual`, serviceOrigin('payment', 3009)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() }, body: JSON.stringify({ reference: input.refundReference }),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null) as { message?: unknown } | null;
      throw new ServiceUnavailableException(typeof payload?.message === 'string' ? payload.message : 'Payment chưa ghi nhận được hoàn tiền thủ công.');
    }
    order.returnRefundReference = input.refundReference;
    order.returnStatus = 'REFUNDED';
    order.status = 'REFUNDED';
    return toOrder(await this.orders.save(order));
  }

  async updateStatus(id: string, status: OrderStatus): Promise<Order> {
    if (status !== 'SHIPPING') throw new ConflictException('Chỉ có thể chuyển đơn từ PREPARING sang SHIPPING. COMPLETED được đồng bộ khi Shipping báo DELIVERED; hủy do khách thực hiện khi đơn còn PREPARING.');

    let shipmentWasCreatedForPreparingOrder = false;
    try {
      return await this.orders.manager.transaction(async manager => {
        const repository = manager.getRepository(OrderEntity);
        const order = await repository.findOne({ where: { id }, relations: { items: true }, lock: { mode: 'pessimistic_write' } });
        if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
        if (order.status !== 'PREPARING' && order.status !== 'SHIPPING') {
          throw new ConflictException(`Không thể kích hoạt giao hàng cho đơn ở trạng thái ${order.status}.`);
        }
        if (!order.userId || !order.deliveryRecipient || !order.deliveryPhone || !order.deliveryAddressText) {
          throw new ConflictException('Đơn này chưa có ảnh chụp địa chỉ giao hàng. Đơn lịch sử cần được xử lý thủ công trước khi kích hoạt giao hàng.');
        }

        const payment = await this.paymentDetails(id);
        if (payment.method === 'MOMO' && payment.status !== 'PAID') {
          throw new ConflictException('Chỉ tạo vận đơn MoMo sau khi thanh toán thành công.');
        }
        if (payment.method !== 'MOMO' && payment.method !== 'COD') {
          throw new ConflictException('Phương thức thanh toán của đơn không hợp lệ.');
        }

        const shipment = await this.createShipment(id, order.userId, {
          recipient: order.deliveryRecipient,
          phone: order.deliveryPhone,
          addressText: order.deliveryAddressText,
        }, Number(order.total), payment.method);
        if (order.status === 'PREPARING') {
          shipmentWasCreatedForPreparingOrder = true;
          order.status = 'SHIPPING';
          await repository.save(order);
        }
        return { ...toOrder(order), shipment };
      });
    } catch (error) {
      if (shipmentWasCreatedForPreparingOrder) await this.cancelShipment(id);
      throw error;
    }
  }

  async confirmCodPayment(orderId: string, ownerId: string): Promise<Order> {
    const order = await this.orders.findOne({ where: { id: orderId }, relations: { items: true } });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    if (order.status !== 'COMPLETED') throw new ConflictException('Chỉ xác nhận COD sau khi đơn giao hoàn thành.');
    const payment = await this.paymentDetails(orderId);
    if (payment.method !== 'COD') throw new ConflictException('Thao tác này chỉ áp dụng cho đơn COD.');
    if (payment.status !== 'PENDING' && payment.status !== 'PAID') throw new ConflictException('Thanh toán COD không ở trạng thái chờ xác nhận.');
    await this.completePayment(orderId, ownerId);
    return { ...toOrder(order), paymentMethod: 'COD', paymentStatus: 'PAID' };
  }

  async cancelByCustomer(id: string, userId: string, refundAccount: string | null): Promise<Order> {
    return this.orders.manager.transaction(async manager => {
      const repository = manager.getRepository(OrderEntity);
      const order = await repository.findOne({ where: { id, userId }, relations: { items: true }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
      const shipment = order.status === 'SHIPPING' ? await this.shipmentDetails(id) : null;
      const canCancel = order.status === 'PREPARING' || (order.status === 'SHIPPING' && shipment?.status === 'READY_TO_PICK');
      if (!canCancel) throw new ConflictException('Chỉ được hủy đơn khi đơn chưa giao cho đơn vị vận chuyển.');
      const payment = await this.paymentDetails(id);
      if (payment.method === 'MOMO') {
        if (payment.status === 'PAID') {
          if (!refundAccount) throw new BadRequestException('Vui lòng cung cấp ngân hàng, số tài khoản và tên chủ tài khoản để nhận tiền hoàn MoMo.');
          if (shipment) await this.cancelShipment(id);
          order.status = 'CANCELLATION_REQUESTED';
          order.returnRefundAccount = refundAccount;
          return toOrder(await repository.save(order));
        }
        if (!['PENDING', 'EXPIRED', 'CANCELLED'].includes(String(payment.status))) {
          throw new ConflictException('Không xác định được trạng thái thanh toán MoMo; vui lòng liên hệ cửa hàng.');
        }
        if (shipment) await this.cancelShipment(id);
        await this.releaseStock(id);
        if (payment.status === 'PENDING') await this.cancelPayment(id, 'customer-cancelled-unpaid-momo-order');
        order.status = 'CANCELLED';
        return toOrder(await repository.save(order));
      }
      if (payment.method !== 'COD') throw new ConflictException('Phương thức thanh toán của đơn không hợp lệ.');
      if (payment.status !== 'PENDING' && payment.status !== 'CANCELLED') {
        throw new ConflictException('Chỉ hủy COD chưa thanh toán được tự động. Đơn đã thanh toán cần được cửa hàng xử lý.');
      }

      if (shipment) await this.cancelShipment(id);
      await this.releaseStock(id);
      if (payment.status === 'PENDING') await this.cancelPayment(id, 'customer-cancelled-cod-order');
      order.status = 'CANCELLED';
      return toOrder(await repository.save(order));
    });
  }

  // Scheduler: hủy các đơn MoMo đang chờ ngay sau thời điểm payment hết hạn.
  async autoCancelExpiredOnlineOrders(now: Date = new Date()): Promise<number> {
    const candidates = await this.orders.find({ where: { status: 'PREPARING' } });
    if (candidates.length === 0) return 0;
    const payments = await this.fetchPaymentIndex();
    let cancelled = 0;
    for (const order of candidates) {
      const payment = payments.get(order.id);
      if (!payment || payment.paymentMethod !== 'MOMO') continue;
      if (payment.paymentStatus !== 'PENDING' && payment.paymentStatus !== 'EXPIRED') continue;
      if (payment.paymentStatus === 'PENDING') {
        const expiresAt = payment.paymentExpiresAt ? Date.parse(payment.paymentExpiresAt) : NaN;
        if (!Number.isFinite(expiresAt) || expiresAt > now.getTime()) continue;
      }
      const done = await this.cancelExpiredOnlineOrder(order.id, payment.paymentStatus);
      if (done) cancelled += 1;
    }
    return cancelled;
  }

  private async cancelExpiredOnlineOrder(orderId: string, paymentStatus: OrderPaymentStatus): Promise<boolean> {
    return this.orders.manager.transaction(async manager => {
      const repository = manager.getRepository(OrderEntity);
      const order = await repository.findOne({ where: { id: orderId }, lock: { mode: 'pessimistic_write' } });
      if (!order || order.status !== 'PREPARING') return false;
      await this.releaseStock(orderId);
      if (paymentStatus === 'PENDING') await this.cancelPayment(orderId, 'auto-cancel-unpaid-online-order-expired');
      order.status = 'CANCELLED';
      await repository.save(order);
      return true;
    });
  }

  async syncShippingStatus(orderId: string, input: ShippingStatusUpdateDto): Promise<Order> {
    const order = await this.orders.findOneBy({ id: orderId });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng tương ứng với vận đơn.');
    if (input.status === 'PICKED') {
      if (order.status !== 'SHIPPING') throw new ConflictException(`Không thể xuất kho khi đơn ở trạng thái ${order.status}.`);
      await this.consumeStock(orderId);
      return toOrder(order);
    }
    if (input.status === 'RETURNED') {
      if (order.status !== 'SHIPPING') throw new ConflictException(`Không thể nhận hàng hoàn khi đơn ở trạng thái ${order.status}.`);
      await this.returnStock(orderId);
      const payment = await this.paymentDetails(orderId);
      if (payment.method === 'COD' && payment.status === 'PENDING') await this.cancelPayment(orderId, 'shipment-returned-before-delivery');
      const result = await this.orders.update({ id: orderId, status: 'SHIPPING' }, { status: 'RETURNED' });
      if (result.affected !== 1 && (await this.orders.findOneBy({ id: orderId }))?.status !== 'RETURNED') throw new ConflictException('Trạng thái đơn đã thay đổi; cần đồng bộ lại vận đơn.');
      if (order.userId) {
        const code = shortOrderCode(orderId);
        await publishNotification({
          recipientId: order.userId,
          type: 'ORDER_RETURN',
          title: `Đơn hàng ${code} đã hoàn về kho`,
          message: `Đơn hàng ${code} của bạn đã được hoàn về kho.`,
          link: '/my-orders',
        });
      }
      return toOrder({ ...order, status: 'RETURNED' });
    }
    if (input.status === 'DELIVERED') {
      const payment = await this.paymentDetails(orderId);
      if (order.status !== 'SHIPPING' && order.status !== 'COMPLETED') {
        throw new ConflictException(`Không thể hoàn tất đơn ở trạng thái ${order.status}.`);
      }
      await this.consumeStock(orderId);
      if (payment.method === 'MOMO') await this.completePayment(orderId);
      if (order.status === 'COMPLETED') return toOrder(order);
      const deliveredAt = order.deliveredAt ?? new Date();
      const result = await this.orders.update({ id: orderId, status: 'SHIPPING' }, { status: 'COMPLETED', deliveredAt });
      if (result.affected !== 1) {
        const current = await this.orders.findOneBy({ id: orderId });
        if (current?.status !== 'COMPLETED') throw new ConflictException('Trạng thái đơn đã thay đổi; cần đồng bộ lại vận đơn.');
        return toOrder(current);
      }
      return toOrder({ ...order, status: 'COMPLETED' });
    }
    if (order.status === 'SHIPPING' || order.status === 'COMPLETED') return toOrder(order);
    throw new ConflictException(`Vận đơn ${input.status} không thể đồng bộ khi đơn ở trạng thái ${order.status}.`);
  }

  async create(input: CreateOrderDto, userId: string): Promise<Order> {
    // MoMo không giới hạn; COD chỉ được tối đa 10 đơn trong ngày cho mỗi khách.
    if (input.paymentMethod === 'COD' && (await this.countTodayCodOrders(userId)) >= COD_DAILY_ORDER_LIMIT) {
      throw new BadRequestException(COD_DAILY_ORDER_LIMIT_MESSAGE);
    }
    const address = await this.getCustomerAddress(userId, input.addressId);
    const response = await serviceFetch(new URL('/products', serviceOrigin('catalog', 3002)));
    if (!response.ok) throw new BadGatewayException('Không lấy được giá sản phẩm.');
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new BadGatewayException('Catalog trả về danh mục không hợp lệ.');
    }
    if (!Array.isArray(payload) || payload.some((product) =>
      !product || typeof product.id !== 'string' || typeof product.name !== 'string' ||
      typeof product.price !== 'number' || !Number.isSafeInteger(product.price) || product.price < 0,
    )) throw new BadGatewayException('Catalog trả về danh mục không hợp lệ.');
    const products = payload as { id: string; name: string; price: number }[];

    const items = input.items.map(({ productId, quantity }) => {
      const product = products.find(entry => entry.id === productId);
      if (!product) throw new BadRequestException(`Sản phẩm ${productId} không tồn tại.`);
      return { productId, quantity, name: product.name, unitPrice: product.price };
    });

    const id = randomUUID();
    const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    if (!Number.isSafeInteger(total)) throw new BadRequestException('Tổng tiền đơn hàng vượt giới hạn hỗ trợ.');
    if (input.paymentMethod === 'MOMO' && (total < 1_000 || total > 50_000_000)) {
      throw new BadRequestException('MoMo sandbox hỗ trợ đơn hàng từ 1.000 đến 50.000.000 VND.');
    }
    await this.reserveStock(id, items.map(({ productId, quantity }) => ({ productId, quantity: String(quantity) })), input.paymentMethod === 'MOMO');
    const order = this.orders.create({
      id,
      userId,
      status: 'PREPARING',
      createdAt: new Date(),
      total: String(total),
      deliveryRecipient: address.recipient,
      deliveryPhone: address.phone,
      deliveryAddressText: address.addressText,
      items: items.map((item) => this.orderItems.create({
        orderId: id,
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: String(item.unitPrice),
      })),
    });
    let saved: OrderEntity;
    try {
      saved = await this.orders.save(order);
    } catch (error) {
      await this.releaseStock(id);
      throw error;
    }
    let checkoutUrl: string | null = null;
    try {
      await this.createPayment(id, userId, total, input.paymentMethod);
      if (input.paymentMethod === 'MOMO') {
        const attemptResponse = await serviceFetch(new URL(`/payments/internal/v1/by-order/${id}/attempts`, serviceOrigin('payment', 3009)), {
          method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
          body: JSON.stringify({ requestId: randomUUID() }),
        }, 45_000);
        if (!attemptResponse.ok) {
          console.error('Payment attempt failed', { orderId: id, status: attemptResponse.status });
          throw new Error('Could not start MoMo checkout');
        }
        const attempt = await attemptResponse.json() as { paymentUrl?: unknown; payUrl?: unknown; simulated?: unknown };
        const url = attempt.paymentUrl ?? attempt.payUrl;
        if (typeof url === 'string' && url.startsWith('https://test-payment.momo.vn/')) checkoutUrl = url;
        else if (attempt.simulated === true && typeof url === 'string' && url.startsWith('/momo-sandbox-gateway?')) checkoutUrl = url;
        else if (attempt.simulated !== true) throw new Error('Missing MoMo checkout URL');
      }
    } catch (error) {
      await this.orders.update({ id }, { status: 'CANCELLED' });
      await this.releaseStock(id);
      await this.cancelPayment(id, 'sales-order-creation-failed');
      console.error('Checkout failed', { orderId: id, method: input.paymentMethod, error: error instanceof Error ? error.name : 'unknown' });
      throw new PublicServiceUnavailableException(input.paymentMethod === 'MOMO'
        ? 'Không thể mở phiên thanh toán MoMo. Đơn đã hủy, bạn có thể thử lại sau hoặc chọn COD.'
        : 'Chưa tạo được giao dịch COD. Đơn đã hủy, vui lòng thử lại sau.');
    }
    await this.notifyOrderCreated(id, userId);
    return { ...toOrder(saved), paymentMethod: input.paymentMethod, checkoutUrl };
  }

  // Báo cho khách vừa đặt đơn thành công và cho kho biết có đơn mới cần chuẩn bị xuất.
  private async notifyOrderCreated(orderId: string, userId: string): Promise<void> {
    const code = shortOrderCode(orderId);
    await Promise.all([
      publishNotification({
        recipientId: userId,
        type: 'ORDER_CREATED',
        title: `Đặt hàng thành công ${code}`,
        message: `Bạn đã đặt thành công đơn hàng ${code}. Bấm để xem chi tiết.`,
        link: '/my-orders',
      }),
      publishNotification({
        recipientRole: 'WAREHOUSE',
        type: 'ORDER_CREATED',
        title: `Đơn hàng mới ${code}`,
        message: `Có đơn hàng mới ${code} cần chuẩn bị xuất kho.`,
        link: '/orders',
      }),
    ]);
  }

  private async getCustomerAddress(userId: string, addressId: string): Promise<{ recipient: string; phone: string; addressText: string }> {
    const response = await serviceFetch(new URL(`/v1/internal/customers/${encodeURIComponent(userId)}/addresses/${encodeURIComponent(addressId)}`, serviceOrigin('customer', 3008)), {
      headers: internalAuthHeaders(),
    });
    if (response.status === 404) throw new BadRequestException('Địa chỉ không tồn tại hoặc không thuộc tài khoản này.');
    if (!response.ok) throw new BadGatewayException('Không xác minh được địa chỉ giao hàng.');
    const payload = await response.json() as { valid?: unknown; address?: { recipient?: unknown; phone?: unknown; addressText?: unknown } };
    if (payload.valid !== true || typeof payload.address?.recipient !== 'string' || typeof payload.address.phone !== 'string' || typeof payload.address.addressText !== 'string')
      throw new BadGatewayException('Customer trả về thông tin địa chỉ không hợp lệ.');
    return { recipient: payload.address.recipient, phone: payload.address.phone, addressText: payload.address.addressText };
  }

  private async createShipment(orderId: string, customerId: string, address: DeliveryAddress, total: number, paymentMethod: 'MOMO' | 'COD') {
    const response = await serviceFetch(new URL('/internal/shipments', serviceOrigin('shipping', 3005)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
      body: JSON.stringify({ salesOrderId: orderId, customerId, ...address, paymentMethod, orderTotal: total }),
    });
    if (!response.ok) throw new BadGatewayException('Không tạo được vận đơn nội bộ. Đơn vẫn ở PREPARING và chưa có mã vận đơn; có thể thử kích hoạt lại.');
    let shipment: { trackingCode?: unknown; status?: unknown };
    try {
      shipment = await response.json() as { trackingCode?: unknown; status?: unknown };
    } catch {
      await this.cancelShipment(orderId);
      throw new BadGatewayException('Shipping trả về dữ liệu không đọc được; đơn vẫn ở PREPARING và chưa có mã vận đơn.');
    }
    if (typeof shipment.trackingCode !== 'string' || shipment.status !== 'READY_TO_PICK') {
      await this.cancelShipment(orderId);
      throw new BadGatewayException('Shipping trả về mã vận đơn hoặc trạng thái không hợp lệ.');
    }
    return { trackingCode: shipment.trackingCode, status: shipment.status };
  }

  private async paymentDetails(orderId: string): Promise<PaymentDetails> {
    const response = await serviceFetch(new URL(`/payments/internal/v1/by-order/${encodeURIComponent(orderId)}`, serviceOrigin('payment', 3009)), { headers: internalAuthHeaders() });
    if (response.status === 404) throw new ConflictException('Chưa có giao dịch thanh toán hợp lệ cho đơn.');
    if (!response.ok) throw new ServiceUnavailableException('Không lấy được trạng thái thanh toán để xử lý đơn.');
    return await response.json() as PaymentDetails;
  }

  private async completePayment(orderId: string, confirmedBy?: string): Promise<void> {
    const response = await serviceFetch(
      new URL(
        `/payments/internal/v1/by-order/${encodeURIComponent(orderId)}/complete`,
        serviceOrigin('payment', 3009),
      ),
      { method: 'POST', headers: { ...(confirmedBy ? { 'content-type': 'application/json' } : {}), ...internalAuthHeaders() }, ...(confirmedBy ? { body: JSON.stringify({ confirmedBy }) } : {}) },
    );
    if (!response.ok) {
      throw new ServiceUnavailableException(
        'Không thể xác nhận thanh toán cho đơn khi giao hàng hoàn tất. Hãy đồng bộ lại trạng thái vận đơn.',
      );
    }
  }

  private async cancelShipment(orderId: string) {
    const response = await serviceFetch(new URL(`/internal/shipments/by-order/${encodeURIComponent(orderId)}`, serviceOrigin('shipping', 3005)), {
      method: 'DELETE', headers: internalAuthHeaders(),
    });
    if (!response.ok && response.status !== 404) throw new ServiceUnavailableException('Đơn không tạo được nhưng chưa hủy được vận đơn nội bộ. Cần đối soát theo mã đơn.');
  }

  private async shipmentDetails(orderId: string): Promise<{ status?: string } | null> {
    const response = await serviceFetch(new URL(`/internal/shipments/by-order/${encodeURIComponent(orderId)}`, serviceOrigin('shipping', 3005)), { headers: internalAuthHeaders() });
    if (response.status === 404) return null;
    if (!response.ok) throw new ServiceUnavailableException('Không xác minh được trạng thái vận đơn để hủy đơn.');
    return response.json() as Promise<{ status?: string }>;
  }

  private async reserveStock(orderId: string, lines: { productId: string; quantity: string }[], requiresPayment = false) {
    const response = await serviceFetch(new URL('/internal/v1/reservations', serviceOrigin('inventory', 3003)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
      body: JSON.stringify({ orderId, operationId: orderId, sourceService: 'sales', requiresPayment, lines }),
    });
    if (response.status === 409 || response.status === 400) throw new ConflictException('Không đủ tồn kho để giữ các sản phẩm trong đơn.');
    if (!response.ok) throw new ServiceUnavailableException('Inventory chưa thể giữ hàng; đơn hàng chưa được tạo.');
  }

  private async releaseStock(orderId: string) {
    const response = await serviceFetch(new URL(`/internal/v1/reservations/by-operation/${orderId}/release`, serviceOrigin('inventory', 3003)), {
      method: 'POST', headers: internalAuthHeaders(), body: '{}',
    });
    if (!response.ok && response.status !== 404) throw new ServiceUnavailableException('Đơn lỗi nhưng chưa giải phóng được tồn kho; cần đối soát reservation.');
  }

  private async consumeStock(orderId: string) {
    const response = await serviceFetch(new URL(`/internal/v1/reservations/by-operation/${orderId}/consume`, serviceOrigin('inventory', 3003)), {
      method: 'POST', headers: internalAuthHeaders(), body: '{}',
    });
    if (!response.ok && response.status !== 404) throw new ServiceUnavailableException('Đơn đã giao nhưng chưa chốt xuất kho; cần đồng bộ lại trạng thái vận đơn.');
    if (response.status === 404) throw new ServiceUnavailableException('Đơn đã giao nhưng không tìm thấy reservation để chốt xuất kho; cần đối soát tồn kho.');
  }

  private async returnStock(orderId: string, items: ReturnConditionItemDto[] = []) {
    const response = await serviceFetch(new URL(`/internal/v1/reservations/by-operation/${orderId}/return`, serviceOrigin('inventory', 3003)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() }, body: JSON.stringify({ items }),
    });
    if (!response.ok) throw new ServiceUnavailableException('Hàng hoàn đã về kho nhưng chưa nhập lại tồn; hãy đồng bộ lại vận đơn.');
  }

  private async createPayment(orderId: string, customerId: string, amount: number, method: 'MOMO' | 'COD') {
    const response = await serviceFetch(new URL('/payments', serviceOrigin('payment', 3009)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
      body: JSON.stringify({ orderId, customerId, amount, method }),
    }, 10_000);
    if (!response.ok) {
      console.error('Payment creation failed', { orderId, status: response.status });
      throw new BadGatewayException('Không tạo được giao dịch thanh toán.');
    }
    const payload = await response.json() as { id?: unknown };
    if (typeof payload.id !== 'string') throw new BadGatewayException('Payment trả về mã thanh toán không hợp lệ.');
    return payload as { id: string };
  }

  private async cancelPayment(orderId: string, reason: string) {
    const response = await serviceFetch(new URL('/payments/internal/v1/by-order/' + encodeURIComponent(orderId) + '/cancel', serviceOrigin('payment', 3009)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() }, body: JSON.stringify({ reason }),
    });
    if (!response.ok && response.status !== 404) throw new ServiceUnavailableException('Không thể đóng giao dịch thanh toán cho đơn.');
  }

  async paymentForOrder(orderId: string, userId: string) {
    const order = await this.orders.findOneBy({ id: orderId, userId });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    const paymentResponse = await serviceFetch(new URL(`/payments/internal/v1/by-order/${encodeURIComponent(orderId)}`, serviceOrigin('payment', 3009)), { headers: internalAuthHeaders() });
    if (!paymentResponse.ok) throw new BadGatewayException('Không lấy được trạng thái thanh toán.');
    const payment = await paymentResponse.json() as { id?: unknown };
    if (typeof payment.id !== 'string') throw new BadGatewayException('Payment trả về dữ liệu không hợp lệ.');
    const response = await serviceFetch(new URL(`/payments/${encodeURIComponent(payment.id)}`, serviceOrigin('payment', 3009)), {
      headers: { 'x-gateway-assertion': signGatewayIdentity({ userId, sessionId: 'sales-payment-read', roles: ['CUSTOMER'] }) },
    });
    if (!response.ok) throw new BadGatewayException('Không lấy được trạng thái thanh toán.');
    return response.json();
  }

  async retryPayment(orderId: string, userId: string) {
    const order = await this.orders.findOneBy({ id: orderId, userId });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
    if (order.status !== 'PREPARING') throw new ConflictException('Chỉ có thể thanh toán lại khi đơn còn đang chờ xử lý.');
    const payment = await this.paymentDetails(orderId);
    const paymentExpiry = payment.expiresAt ? Date.parse(payment.expiresAt) : NaN;
    if (payment.method !== 'MOMO' || payment.status !== 'PENDING' || !Number.isFinite(paymentExpiry) || paymentExpiry <= Date.now()) {
      throw new ConflictException('Chỉ có thể thanh toán lại cho đơn MoMo còn trong thời hạn.');
    }
    if (!payment.id) throw new BadGatewayException('Payment không trả về mã hợp lệ.');
    const detailsResponse = await serviceFetch(new URL(`/payments/${encodeURIComponent(payment.id)}`, serviceOrigin('payment', 3009)), { headers: internalAuthHeaders() });
    if (!detailsResponse.ok) throw new BadGatewayException('Không lấy được lần thử thanh toán MoMo.');
    const details = await detailsResponse.json() as { attempts?: { id: string; status: string; payUrl?: string | null }[] };
    const activeAttempts = (details.attempts ?? []).filter(attempt => ['CREATING', 'PENDING', 'UNKNOWN'].includes(attempt.status));
    const availableUrl = activeAttempts.find(attempt => attempt.status === 'PENDING' && attempt.payUrl)?.payUrl;
    if (availableUrl) return { paymentUrl: availableUrl, simulated: availableUrl.startsWith('/momo-sandbox-gateway?') };
    for (const attempt of activeAttempts) {
      const queryResponse = await serviceFetch(new URL(`/payment-attempts/${encodeURIComponent(attempt.id)}/query`, serviceOrigin('payment', 3009)), { method: 'POST', headers: internalAuthHeaders() }, 45_000);
      if (!queryResponse.ok) {
        const message = await queryResponse.text().catch(() => '');
        throw new ConflictException(message || 'Chưa xác định được kết quả MoMo; vui lòng thử lại sau.');
      }
    }
    if (activeAttempts.length) {
      const freshPayment = await this.paymentDetails(orderId);
      if (freshPayment.status !== 'PENDING' || !freshPayment.expiresAt || Date.parse(freshPayment.expiresAt) <= Date.now()) {
        throw new ConflictException('MoMo payment is no longer pending or has expired.');
      }
      const freshDetailsResponse = await serviceFetch(new URL(`/payments/${encodeURIComponent(payment.id)}`, serviceOrigin('payment', 3009)), { headers: internalAuthHeaders() });
      const freshDetails = freshDetailsResponse.ok ? await freshDetailsResponse.json() as { attempts?: { status: string; payUrl?: string | null }[] } : null;
      const freshUrl = freshDetails?.attempts?.find(attempt => attempt.status === 'PENDING' && attempt.payUrl)?.payUrl;
      if (freshUrl) return { paymentUrl: freshUrl, simulated: freshUrl.startsWith('/momo-sandbox-gateway?') };
      throw new ConflictException('Could not resolve the active MoMo payment attempt. Please try again shortly.');
    }
    const response = await serviceFetch(new URL(`/payments/internal/v1/by-order/${encodeURIComponent(orderId)}/retry`, serviceOrigin('payment', 3009)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
      body: JSON.stringify({ requestId: randomUUID() }),
    }, 45_000);
    if (!response.ok) {
      const message = await response.text().catch(() => '');
      throw new ConflictException(message || 'Không tạo được phiên thanh toán mới.');
    }
    return response.json();
  }

  async refundManually(input: { orderId: string; reference: string }) {
    return this.orders.manager.transaction(async manager => {
      const repository = manager.getRepository(OrderEntity);
      const order = await repository.findOne({ where: { id: input.orderId }, lock: { mode: 'pessimistic_write' } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
      if (order.status !== 'CANCELLATION_REQUESTED' && order.status !== 'REFUNDED') {
        throw new ConflictException('Chỉ ghi nhận hoàn tiền thủ công cho đơn đang chờ xử lý hủy.');
      }
      const payment = await this.paymentDetails(input.orderId);
      if ((payment.method !== 'MOMO' && payment.method !== 'COD') || (payment.status !== 'PAID' && payment.status !== 'REFUNDED')) {
        throw new ConflictException('Chỉ hoàn thủ công được cho đơn COD hoặc MoMo đã thanh toán thành công.');
      }
      const response = await serviceFetch(new URL(`/payments/internal/v1/by-order/${encodeURIComponent(input.orderId)}/refund-manual`, serviceOrigin('payment', 3009)), {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
        body: JSON.stringify({ reference: input.reference }),
      }, 45_000);
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: unknown; error?: { message?: unknown } } | null;
        const message = typeof payload?.message === 'string'
          ? payload.message
          : typeof payload?.error?.message === 'string'
            ? payload.error.message
            : 'Payment chưa ghi nhận được hoàn tiền thủ công.';
        if (response.status === 409) throw new ConflictException(message);
        throw new ServiceUnavailableException(message);
      }
      if (order.status !== 'REFUNDED') {
        await this.releaseStock(order.id);
        order.status = 'REFUNDED';
      }
      order.returnRefundReference = input.reference;
      return toOrder(await repository.save(order));
    });
  }
}
