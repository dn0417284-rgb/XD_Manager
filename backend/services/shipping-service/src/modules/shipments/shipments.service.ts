import { ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { internalAuthHeaders } from '../../../../../shared/internal-auth';
import { serviceFetch, serviceOrigin } from '../../../../../shared/service-http';
import { publishNotification, shortOrderCode } from '../../../../../shared/notification-publisher';
import type { CreateInternalShipmentInput, UpdateShipmentStatusInput } from './shipments.dto';
import { ShipmentEntity, ShipmentStatusHistoryEntity, toOwnerShipmentDto, toShipmentDto, type ShipmentStatus } from './shipments.entity';

const transitions: Record<ShipmentStatus, ShipmentStatus[]> = {
  READY_TO_PICK: ['PICKED'],
  PICKED: ['DELIVERING'],
  DELIVERING: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['RETURNING'],
  RETURNING: ['RETURNED'],
  RETURNED: [],
  DELIVERED: [],
};

@Injectable()
export class ShipmentsService {
  constructor(
    @InjectRepository(ShipmentEntity) private readonly shipments: Repository<ShipmentEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async create(input: CreateInternalShipmentInput) {
    const existing = await this.shipments.findOneBy({ salesOrderId: input.salesOrderId });
    if (existing) {
      if (existing.customerId !== input.customerId) throw new ConflictException('Đơn vận chuyển đã tồn tại với dữ liệu khách hàng khác.');
      return toShipmentDto(existing);
    }
    const shipment = await this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(ShipmentEntity);
      const found = await repo.findOneBy({ salesOrderId: input.salesOrderId });
      if (found) return found;
      const entity = repo.create({
        id: randomUUID(), salesOrderId: input.salesOrderId, customerId: input.customerId,
        trackingCode: `XD${randomUUID().replaceAll('-', '').toUpperCase()}`,
        status: 'READY_TO_PICK', recipient: input.recipient, phone: input.phone,
        addressText: input.addressText, paymentMethod: input.paymentMethod, orderTotal: String(input.orderTotal),
      });
      const saved = await repo.save(entity);
      const histories = manager.getRepository(ShipmentStatusHistoryEntity);
      await histories.save(histories.create({
        id: randomUUID(), shipmentId: saved.id, status: 'READY_TO_PICK', note: 'Đơn vận chuyển nội bộ được tạo.', changedBy: null,
      }));
      return saved;
    });
    return toShipmentDto(shipment);
  }

  async list(): Promise<ReturnType<typeof toOwnerShipmentDto>[]> {
    const rows = await this.shipments.find({ order: { createdAt: 'DESC', id: 'DESC' } });
    return rows.map(toOwnerShipmentDto);
  }

  async findByOrder(salesOrderId: string, customerId: string, canReadAll: boolean) {
    const shipment = await this.shipments.findOne({
      where: canReadAll ? { salesOrderId } : { salesOrderId, customerId },
      relations: { history: true },
    });
    if (!shipment) throw new NotFoundException('Chưa có thông tin vận chuyển cho đơn hàng này.');
    return toShipmentDto(shipment, true);
  }

  async findByTrackingCode(trackingCode: string, customerId: string) {
    const shipment = await this.shipments.findOne({ where: { trackingCode, customerId }, relations: { history: true } });
    if (!shipment) throw new NotFoundException('Không tìm thấy mã vận đơn trong tài khoản này.');
    return toShipmentDto(shipment, true);
  }

  async findInternalByOrder(salesOrderId: string) {
    const shipment = await this.shipments.findOneBy({ salesOrderId });
    if (!shipment) throw new NotFoundException('Không tìm thấy vận đơn.');
    return toShipmentDto(shipment);
  }

  async updateStatus(id: string, input: UpdateShipmentStatusInput, actorId: string) {
    const result = await this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(ShipmentEntity);
      const shipment = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!shipment) throw new NotFoundException('Không tìm thấy đơn vận chuyển.');
      if (shipment.status !== input.status && !transitions[shipment.status].includes(input.status))
        throw new ConflictException(`Không thể chuyển trạng thái từ “${shipment.status}” sang “${input.status}”.`);
      if (shipment.status !== input.status) {
        shipment.status = input.status;
        const saved = await repo.save(shipment);
        const histories = manager.getRepository(ShipmentStatusHistoryEntity);
        await histories.save(histories.create({
          id: randomUUID(), shipmentId: shipment.id, status: input.status, note: input.note, failureReason: input.failureReason, changedBy: actorId,
        }));
          await this.syncOrderStatus(shipment.salesOrderId, shipment.status);
        const notifyStatus = input.status === 'DELIVERING' || input.status === 'DELIVERED' ? input.status : null;
        return { dto: toShipmentDto(saved), customerId: shipment.customerId, salesOrderId: shipment.salesOrderId, notifyStatus };
      }
      await this.syncOrderStatus(shipment.salesOrderId, shipment.status);
      return { dto: toShipmentDto(shipment), customerId: shipment.customerId, salesOrderId: shipment.salesOrderId, notifyStatus: null as ShipmentStatus | null };
    });
    if (result.notifyStatus) {
      await this.notifyCustomerDelivery(result.customerId, result.salesOrderId, result.notifyStatus);
    }
    return result.dto;
  }

  // Báo cho khách khi đơn bắt đầu được giao và khi giao thành công.
  private async notifyCustomerDelivery(customerId: string, salesOrderId: string, status: ShipmentStatus): Promise<void> {
    const code = shortOrderCode(salesOrderId);
    if (status === 'DELIVERING') {
      await publishNotification({
        recipientId: customerId,
        type: 'ORDER_SHIPPING',
        title: `Đơn hàng ${code} đang giao`,
        message: `Đơn hàng ${code} của bạn đang trên đường giao.`,
        link: '/my-orders',
      });
      return;
    }
    if (status === 'DELIVERED') {
      await publishNotification({
        recipientId: customerId,
        type: 'ORDER_DELIVERED',
        title: `Đơn hàng ${code} đã giao thành công`,
        message: `Đơn hàng ${code} đã giao thành công.`,
        link: '/my-orders',
      });
    }
  }

  private async syncOrderStatus(salesOrderId: string, status: ShipmentStatus) {
    const response = await serviceFetch(new URL(`/internal/v1/orders/${encodeURIComponent(salesOrderId)}/shipping-status`, serviceOrigin('sales', 3004)), {
      method: 'POST', headers: { 'content-type': 'application/json', ...internalAuthHeaders() },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) throw new ServiceUnavailableException(`Sales/Inventory chưa xác nhận xử lý trạng thái ${status}. Trạng thái vận đơn chưa được lưu; hãy thử cập nhật lại.`);
  }

  async cancelCreation(salesOrderId: string) {
    return this.dataSource.transaction(async manager => {
      const repo = manager.getRepository(ShipmentEntity);
      const shipment = await repo.findOne({ where: { salesOrderId }, lock: { mode: 'pessimistic_write' } });
      if (!shipment) return { success: true, found: false };
      if (shipment.status !== 'READY_TO_PICK') throw new ConflictException('Vận đơn đã được xử lý; không thể xóa trong quá trình hoàn tác.');
      await repo.remove(shipment);
      return { success: true, found: true };
    });
  }

}
