import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { OrderEntity } from '../orders/orders.entity';
import { OrderItemEntity } from '../orders/order-item.entity';
import { OrderStatusHistoryEntity } from '../orders/order-status-history.entity';
import { ReturnDecisionEntity } from './return-decision.entity';
import { ReturnRequestEntity } from './return-request.entity';
import { ReturnRequestItemEntity } from './return-request-item.entity';
import type {
  CreateReturnDto, DecideReturnDto, InspectReturnDto,
} from './returns.dto';

@Injectable()
export class ReturnsService {
  constructor(
    @InjectRepository(ReturnRequestEntity)
    private readonly returnRepo: Repository<ReturnRequestEntity>,
    @InjectRepository(ReturnRequestItemEntity)
    private readonly itemRepo: Repository<ReturnRequestItemEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async list(filter: { orderId?: string; customerId?: string; status?: string }) {
    const qb = this.returnRepo.createQueryBuilder('r')
      .leftJoinAndSelect(ReturnRequestItemEntity, 'ri', 'ri.return_request_id = r.id')
      .orderBy('r.requested_at', 'DESC');
    if (filter.orderId) qb.andWhere('r.order_id = :orderId', { orderId: filter.orderId });
    if (filter.customerId) qb.andWhere('r.customer_id = :customerId', { customerId: filter.customerId });
    if (filter.status) qb.andWhere('r.status = :status', { status: filter.status });
    // Return stable entity shape with child items.
    const requests = await this.returnRepo.find({
      where: {
        ...(filter.orderId ? { orderId: filter.orderId } : {}),
        ...(filter.customerId ? { customerId: filter.customerId } : {}),
        ...(filter.status ? { status: filter.status } : {}),
      },
      order: { requestedAt: 'DESC' },
    });
    const ids = requests.map((r) => r.id);
    if (!ids.length) return [];
    const items = await this.itemRepo.find({ where: ids.map((returnRequestId) => ({ returnRequestId })) });
    return requests.map((request) => ({
      ...request,
      items: items.filter((item) => item.returnRequestId === request.id),
    }));
  }

  async find(id: string) {
    const request = await this.returnRepo.findOne({ where: [{ id }, { code: id }] });
    if (!request) throw new NotFoundException('Không tìm thấy yêu cầu trả hàng.');
    const items = await this.itemRepo.find({ where: { returnRequestId: request.id } });
    const decisions = await this.dataSource.getRepository(ReturnDecisionEntity).find({
      where: { returnRequestId: request.id },
      order: { occurredAt: 'ASC' },
    });
    return { ...request, items, decisions };
  }

  async create(input: CreateReturnDto) {
    return this.dataSource.transaction(async (manager) => {
      const orders = manager.getRepository(OrderEntity);
      const order = await orders.findOne({
        where: { id: input.orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng.');
      if (order.customerId !== input.customerId) {
        throw new ConflictException('Đơn hàng không thuộc khách hàng này.');
      }
      if (!['DELIVERED', 'COMPLETED', 'RETURN_REQUESTED'].includes(order.status)) {
        throw new ConflictException('Chỉ đơn đã giao hoặc đã hoàn tất mới được yêu cầu trả hàng.');
      }
      if (order.status === 'RETURN_REQUESTED') {
        throw new ConflictException('Đơn hàng đã có yêu cầu trả hàng đang xử lý.');
      }

      const orderItems = await manager.getRepository(OrderItemEntity).find({
        where: input.items.map((item) => ({ id: item.orderItemId, orderId: order.id })),
      });
      if (orderItems.length !== input.items.length) {
        throw new BadRequestException('Có sản phẩm không thuộc đơn hàng.');
      }

      let expectedRefund = 0n;
      const returnId = randomUUID();
      const returnItems = input.items.map((requested) => {
        const orderItem = orderItems.find((item) => item.id === requested.orderItemId)!;
        const orderedQty = Number(orderItem.quantity);
        if (requested.quantity > orderedQty) {
          throw new BadRequestException(`Số lượng trả vượt số lượng đã mua: ${orderItem.nameSnapshot}.`);
        }
        const allocated = BigInt(orderItem.linePayable) * BigInt(Math.round(requested.quantity * 1000)) /
          BigInt(Math.round(orderedQty * 1000));
        expectedRefund += allocated;
        return manager.create(ReturnRequestItemEntity, {
          id: randomUUID(),
          returnRequestId: returnId,
          orderItemId: orderItem.id,
          requestedQty: requested.quantity.toFixed(3),
          approvedQty: null,
          acceptedQty: null,
          allocatedPaidAmount: allocated.toString(),
        });
      });

      const now = new Date();
      const code = `RET-${now.toISOString().slice(2, 10).replace(/-/g, '')}-${returnId.slice(0, 4).toUpperCase()}`;
      const request = manager.create(ReturnRequestEntity, {
        id: returnId,
        code,
        orderId: order.id,
        customerId: input.customerId,
        conversationId: input.conversationId,
        status: 'REQUESTED',
        reason: input.reason,
        evidenceKeys: input.evidenceKeys,
        expectedRefund: expectedRefund.toString(),
        approvedRefund: null,
        decidedBy: null,
        decisionAt: null,
        decisionReason: null,
        shippingPolicySnapshot: null,
        reverseShipmentId: null,
        refundId: null,
        version: 1,
      });
      await manager.save(request);
      await manager.save(returnItems);

      const previous = order.status;
      order.status = 'RETURN_REQUESTED';
      order.version += 1;
      await orders.save(order);
      await manager.save(OrderStatusHistoryEntity, manager.create(OrderStatusHistoryEntity, {
        id: randomUUID(),
        orderId: order.id,
        fromStatus: previous,
        toStatus: order.status,
        actorId: input.customerId,
        source: 'CUSTOMER',
        reason: `Tạo yêu cầu trả hàng ${code}`,
      }));
      return { ...request, items: returnItems };
    });
  }

  async decide(id: string, input: DecideReturnDto) {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ReturnRequestEntity);
      const request = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!request) throw new NotFoundException('Không tìm thấy yêu cầu trả hàng.');
      if (request.status !== 'REQUESTED') {
        throw new ConflictException('Chỉ yêu cầu ở trạng thái REQUESTED mới được duyệt hoặc từ chối.');
      }
      const itemsRepo = manager.getRepository(ReturnRequestItemEntity);
      const items = await itemsRepo.find({ where: { returnRequestId: request.id } });
      const fromStatus = request.status;

      if (input.decision === 'REJECT') {
        request.status = 'REJECTED';
        request.decidedBy = input.actorId;
        request.decisionAt = new Date();
        request.decisionReason = input.reason ?? null;
        request.version += 1;
        await repo.save(request);
        await this.recordDecision(manager, request, fromStatus, input.actorId, input.reason ?? null);
        await this.restoreOrderAfterRejection(manager, request, input.actorId);
        return { ...request, items };
      }

      const approved = input.items ?? items.map((item) => ({
        orderItemId: item.orderItemId,
        approvedQuantity: Number(item.requestedQty),
      }));
      if (approved.length !== items.length) {
        throw new BadRequestException('Phải quyết định số lượng cho tất cả sản phẩm trong yêu cầu.');
      }
      let approvedRefund = 0n;
      for (const item of items) {
        const decision = approved.find((entry) => entry.orderItemId === item.orderItemId);
        if (!decision || decision.approvedQuantity > Number(item.requestedQty)) {
          throw new BadRequestException('Số lượng duyệt không hợp lệ.');
        }
        item.approvedQty = decision.approvedQuantity.toFixed(3);
        const requested = Math.round(Number(item.requestedQty) * 1000);
        const approvedQty = Math.round(decision.approvedQuantity * 1000);
        approvedRefund += BigInt(item.allocatedPaidAmount) * BigInt(approvedQty) / BigInt(requested);
      }
      request.status = 'APPROVED';
      request.decidedBy = input.actorId;
      request.decisionAt = new Date();
      request.decisionReason = input.reason ?? null;
      request.approvedRefund = approvedRefund.toString();
      request.version += 1;
      await itemsRepo.save(items);
      await repo.save(request);
      await this.recordDecision(manager, request, fromStatus, input.actorId, input.reason ?? null);
      return { ...request, items };
    });
  }

  async inspect(id: string, input: InspectReturnDto) {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ReturnRequestEntity);
      const request = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!request) throw new NotFoundException('Không tìm thấy yêu cầu trả hàng.');
      if (request.status !== 'APPROVED') {
        throw new ConflictException('Chỉ yêu cầu đã APPROVED mới được kiểm hàng.');
      }
      const itemsRepo = manager.getRepository(ReturnRequestItemEntity);
      const items = await itemsRepo.find({ where: { returnRequestId: request.id } });
      if (input.items.length !== items.length) {
        throw new BadRequestException('Phải nhập kết quả kiểm hàng cho tất cả sản phẩm đã duyệt.');
      }
      let acceptedRefund = 0n;
      for (const item of items) {
        const result = input.items.find((entry) => entry.orderItemId === item.orderItemId);
        if (!result || result.acceptedQuantity > Number(item.approvedQty ?? 0)) {
          throw new BadRequestException('Số lượng chấp nhận không hợp lệ.');
        }
        item.acceptedQty = result.acceptedQuantity.toFixed(3);
        const approvedQty = Math.round(Number(item.approvedQty ?? 0) * 1000);
        const acceptedQty = Math.round(result.acceptedQuantity * 1000);
        if (approvedQty > 0) {
          acceptedRefund += BigInt(item.allocatedPaidAmount) * BigInt(acceptedQty) / BigInt(Math.round(Number(item.requestedQty) * 1000));
        }
      }
      const fromStatus = request.status;
      request.status = 'INSPECTED';
      request.approvedRefund = acceptedRefund.toString();
      request.version += 1;
      await itemsRepo.save(items);
      await repo.save(request);
      await this.recordDecision(manager, request, fromStatus, input.actorId, 'Hoàn tất kiểm hàng.');
      return { ...request, items };
    });
  }

  async close(id: string, body: { actorId?: unknown; reason?: unknown }) {
    const actorId = typeof body?.actorId === 'string' && body.actorId.trim() ? body.actorId.trim() : null;
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : null;
    if (!actorId) throw new BadRequestException('actorId không hợp lệ.');
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ReturnRequestEntity);
      const request = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!request) throw new NotFoundException('Không tìm thấy yêu cầu trả hàng.');
      if (!['INSPECTED', 'REJECTED'].includes(request.status)) {
        throw new ConflictException('Chỉ yêu cầu đã kiểm hàng hoặc bị từ chối mới được đóng.');
      }
      const fromStatus = request.status;
      request.status = 'CLOSED';
      request.version += 1;
      await repo.save(request);
      await this.recordDecision(manager, request, fromStatus, actorId, reason ?? 'Đóng yêu cầu trả hàng.');
      if (fromStatus === 'INSPECTED') {
        const orderRepo = manager.getRepository(OrderEntity);
        const order = await orderRepo.findOne({ where: { id: request.orderId }, lock: { mode: 'pessimistic_write' } });
        if (order && order.status === 'RETURN_REQUESTED') {
          const fromOrder = order.status;
          order.status = 'COMPLETED';
          order.version += 1;
          await orderRepo.save(order);
          await manager.save(OrderStatusHistoryEntity, manager.create(OrderStatusHistoryEntity, {
            id: randomUUID(), orderId: order.id, fromStatus: fromOrder, toStatus: order.status,
            actorId, source: 'RETURNS', reason: `Đóng yêu cầu trả hàng ${request.code}`,
          }));
        }
      } else {
        await this.restoreOrderAfterRejection(manager, request, actorId);
      }
      return request;
    });
  }

  private async recordDecision(
    manager: import('typeorm').EntityManager,
    request: ReturnRequestEntity,
    fromStatus: string,
    actorId: string,
    reason: string | null,
  ) {
    await manager.save(ReturnDecisionEntity, manager.create(ReturnDecisionEntity, {
      id: randomUUID(),
      returnRequestId: request.id,
      fromStatus,
      toStatus: request.status,
      actorId,
      reason,
      snapshot: { approvedRefund: request.approvedRefund, version: request.version },
    }));
  }

  private async restoreOrderAfterRejection(
    manager: import('typeorm').EntityManager,
    request: ReturnRequestEntity,
    actorId: string,
  ) {
    const orderRepo = manager.getRepository(OrderEntity);
    const order = await orderRepo.findOne({ where: { id: request.orderId }, lock: { mode: 'pessimistic_write' } });
    if (!order || order.status !== 'RETURN_REQUESTED') return;
    const from = order.status;
    order.status = 'DELIVERED';
    order.version += 1;
    await orderRepo.save(order);
    await manager.save(OrderStatusHistoryEntity, manager.create(OrderStatusHistoryEntity, {
      id: randomUUID(), orderId: order.id, fromStatus: from, toStatus: order.status,
      actorId, source: 'RETURNS', reason: `Yêu cầu trả hàng ${request.code} bị từ chối/đóng`,
    }));
  }
}
