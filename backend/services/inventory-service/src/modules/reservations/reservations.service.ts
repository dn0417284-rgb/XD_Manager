import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Decimal } from 'decimal.js';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ErrorCodes, conflict, notFound, unprocessable } from '../../common/api-error';
import { listResponse, normalizePagination, type ListResponse } from '../../common/api-response';
import type { ActorContext } from '../../common/current-actor.decorator';
import { AuditService } from '../../infrastructure/audit/audit.service';
import { StockService } from '../stock/stock.service';
import type { MovementLine } from '../stock/stock.service';
import {
  toDamagedReturnDto,
  toReservationDto,
  type DamagedReturnDto,
  type ListDamagedReturnsQueryDto,
  type ListReservationsQueryDto,
  type ReservationDto,
  type ReserveDto,
  type ReserveLineDto,
  type ReturnCondition,
  type ReturnLineConditionDto,
} from './reservations.dto';
import {
  DamagedReturnEntity,
  ReservationEntity,
  ReservationItemEntity,
  type DamagedReturnCondition,
} from './reservations.entity';

const DEFAULT_HOLD_MINUTES = 30;
const EXPIRED_RELEASE_NOTE = 'Tự động giải phóng do đơn quá hạn thanh toán/xác nhận';
const DAMAGED_RETURN_NOTE = 'Hàng hoàn trả hư hỏng/lỗi thời — chuyển kho xử lý';





@Injectable()
export class ReservationsService {
  constructor(
    @InjectRepository(ReservationEntity)
    private readonly reservations: Repository<ReservationEntity>,
    @InjectRepository(ReservationItemEntity)
    private readonly items: Repository<ReservationItemEntity>,
    @InjectRepository(DamagedReturnEntity)
    private readonly damagedReturns: Repository<DamagedReturnEntity>,
    private readonly dataSource: DataSource,
    private readonly stock: StockService,
    private readonly audit: AuditService,
  ) {}

  async list(query: ListReservationsQueryDto): Promise<ListResponse<ReservationDto>> {
    const { page, pageSize, skip } = normalizePagination(query.page, query.pageSize);
    const builder = this.reservations.createQueryBuilder('reservation');
    if (query.status) {
      builder.andWhere('reservation.status = :status', { status: query.status });
    }
    if (query.orderId) {
      builder.andWhere('reservation.orderId = :orderId', { orderId: query.orderId });
    }
    const [rows, total] = await builder
      .orderBy('reservation.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();
    const data = await Promise.all(rows.map((row) => this.buildDto(this.dataSource.manager, row)));
    return listResponse(data, { page, pageSize, total });
  }

  async getByOperationId(operationId: string): Promise<ReservationDto> {
    const reservation = await this.reservations.findOne({ where: { operationId } });
    if (!reservation) {
      throw notFound('Không tìm thấy yêu cầu giữ hàng.');
    }
    return this.buildDto(this.dataSource.manager, reservation);
  }






  async reserve(dto: ReserveDto, actor: ActorContext): Promise<ReservationDto> {
    const existing = await this.reservations.findOne({ where: { operationId: dto.operationId } });
    if (existing) {
      return this.buildDto(this.dataSource.manager, existing);
    }

    const lines = this.normalizeLines(dto.lines);
    const sourceService = dto.sourceService ?? 'sales';
    const now = new Date();

    // Đơn chờ thanh toán online/chưa xác nhận: hệ thống tự đặt thời hạn giữ hàng mặc định 30 phút.
    const holdMinutes =
      dto.holdMinutes ?? (dto.requiresPayment ? DEFAULT_HOLD_MINUTES : null);
    const expiresAt = dto.expiresAt
      ? new Date(dto.expiresAt)
      : holdMinutes
        ? new Date(now.getTime() + holdMinutes * 60_000)
        : null;

    return this.dataSource.transaction(async (manager) => {
      const concurrent = await manager
        .getRepository(ReservationEntity)
        .findOne({ where: { operationId: dto.operationId } });
      if (concurrent) {
        return this.buildDto(manager, concurrent);
      }

      const balances = await this.stock.lockBalances(
        manager,
        lines.map((line) => line.productId),
      );
      await this.stock.assertNoInventoryLock(
        manager,
        lines.map((line) => line.productId),
        now,
      );

      for (const line of lines) {
        const balance = balances.get(line.productId);
        const available = balance
          ? new Decimal(balance.onHand).minus(new Decimal(balance.reserved))
          : new Decimal(0);
        if (!balance || available.lt(new Decimal(line.quantity))) {
          throw unprocessable(
            ErrorCodes.INSUFFICIENT_STOCK,
            `Không đủ hàng khả dụng cho sản phẩm ${line.productId} (cần ${line.quantity}).`,
          );
        }
      }

      const reservationId = randomUUID();
      await manager.insert(ReservationEntity, {
        id: reservationId,
        orderId: dto.orderId ?? null,
        operationId: dto.operationId,
        sourceService,
        status: 'ACTIVE',
        expiresAt,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });
      await manager.insert(
        ReservationItemEntity,
        lines.map((line) => ({
          reservationId,
          productId: line.productId,
          quantity: line.quantity,
        })),
      );

      const write = await this.stock.writeOperation(manager, {
        sourceService,
        sourceId: dto.operationId,
        operationType: 'RESERVE',
        reservationId,
        result: { reservationId, orderId: dto.orderId ?? null, lines },
      });

      await this.stock.applyDeltas(
        manager,
        lines.map((line) => ({
          productId: line.productId,
          onHandDelta: '0',
          reservedDelta: line.quantity,
        })),
        now,
      );

      await this.stock.writeMovements(manager, write.operationId, this.movementLines(lines), now);
      await this.stock.emitStockUpdated(manager, {
        operationId: write.operationId,
        sourceService,
        occurredAt: now,
        changes: lines.map((line) => ({
          productId: line.productId,
          movementType: 'RESERVE' as const,
          onHandDelta: '0',
          reservedDelta: line.quantity,
        })),
      });

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'reservation.reserve',
          entityType: 'reservation',
          entityId: reservationId,
          result: 'SUCCESS',
          detail: { orderId: dto.orderId ?? null, operationId: dto.operationId },
        },
        manager,
      );

      const saved = await manager
        .getRepository(ReservationEntity)
        .findOneOrFail({ where: { id: reservationId } });
      return this.buildDto(manager, saved);
    });
  }


  async release(reservationId: string, actor: ActorContext): Promise<ReservationDto> {
    const current = await this.loadReservation(reservationId);
    if (current.status === 'RELEASED' || current.status === 'EXPIRED') {
      return this.buildDto(this.dataSource.manager, current);
    }
    if (current.status === 'CONSUMED' || current.status === 'RETURNED') {
      throw conflict(
        ErrorCodes.RESERVATION_STATE_CONFLICT,
        'Không thể giải phóng reservation đã xuất kho.',
      );
    }

    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      const reservation = await this.lockReservation(manager, reservationId);
      if (reservation.status === 'RELEASED' || reservation.status === 'EXPIRED') {
        return this.buildDto(manager, reservation);
      }
      if (reservation.status === 'CONSUMED' || reservation.status === 'RETURNED') {
        throw conflict(
          ErrorCodes.RESERVATION_STATE_CONFLICT,
          'Không thể giải phóng reservation đã xuất kho.',
        );
      }

      return this.performRelease(manager, reservation, now, {
        status: 'RELEASED',
        note: 'Giải phóng giữ hàng',
        auditAction: 'reservation.release',
        actorId: actor.id,
      });
    });
  }

  /**
   * Scheduler gọi định kỳ: quét các phiếu giữ hàng ACTIVE đã quá expires_at và tự động giải phóng.
   * Trả về số phiếu đã giải phóng trong lượt quét.
   */
  async releaseExpired(now: Date = new Date(), batchSize = 100): Promise<number> {
    const candidates = await this.reservations
      .createQueryBuilder('reservation')
      .select('reservation.id', 'id')
      .where('reservation.status = :status', { status: 'ACTIVE' })
      .andWhere('reservation.expiresAt IS NOT NULL')
      .andWhere('reservation.expiresAt <= :now', { now })
      .orderBy('reservation.expiresAt', 'ASC')
      .limit(batchSize)
      .getRawMany<{ id: string }>();

    let released = 0;
    for (const { id } of candidates) {
      const done = await this.releaseExpiredOne(id, now);
      if (done) {
        released += 1;
      }
    }
    return released;
  }

  private async releaseExpiredOne(reservationId: string, now: Date): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const reservation = await this.lockReservation(manager, reservationId);
      if (
        reservation.status !== 'ACTIVE' ||
        !reservation.expiresAt ||
        reservation.expiresAt.getTime() > now.getTime()
      ) {
        return false;
      }
      await this.performRelease(manager, reservation, now, {
        status: 'EXPIRED',
        note: EXPIRED_RELEASE_NOTE,
        auditAction: 'reservation.expire',
        actorId: null,
      });
      return true;
    });
  }

  private async performRelease(
    manager: EntityManager,
    reservation: ReservationEntity,
    now: Date,
    options: {
      status: 'RELEASED' | 'EXPIRED';
      note: string;
      auditAction: string;
      actorId: string | null;
    },
  ): Promise<ReservationDto> {
    const items = await manager
      .getRepository(ReservationItemEntity)
      .find({ where: { reservationId: reservation.id } });
    const lines = items.map((item) => ({ productId: item.productId, quantity: item.quantity }));

    await this.stock.lockBalances(
      manager,
      lines.map((line) => line.productId),
    );
    await this.stock.applyDeltas(
      manager,
      lines.map((line) => ({
        productId: line.productId,
        onHandDelta: '0',
        reservedDelta: new Decimal(line.quantity).negated().toFixed(3),
      })),
      now,
    );

    await manager.update(
      ReservationEntity,
      { id: reservation.id },
      {
        status: options.status,
        version: reservation.version + 1,
        updatedAt: now,
      },
    );

    const write = await this.stock.writeOperation(manager, {
      sourceService: reservation.sourceService,
      sourceId: reservation.operationId,
      operationType: 'RELEASE',
      reservationId: reservation.id,
      result: {
        reservationId: reservation.id,
        releasedAt: now.toISOString(),
        status: options.status,
      },
    });
    await this.stock.writeMovements(
      manager,
      write.operationId,
      lines.map((line) => ({
        productId: line.productId,
        movementType: 'RELEASE' as const,
        onHandDelta: '0',
        reservedDelta: new Decimal(line.quantity).negated().toFixed(3),
        note: options.note,
      })),
      now,
    );
    await this.stock.emitStockUpdated(manager, {
      operationId: write.operationId,
      sourceService: reservation.sourceService,
      occurredAt: now,
      changes: lines.map((line) => ({
        productId: line.productId,
        movementType: 'RELEASE' as const,
        onHandDelta: '0',
        reservedDelta: new Decimal(line.quantity).negated().toFixed(3),
      })),
    });

    await this.audit.record(
      {
        actorId: options.actorId,
        action: options.auditAction,
        entityType: 'reservation',
        entityId: reservation.id,
        result: 'SUCCESS',
      },
      manager,
    );

    reservation.status = options.status;
    reservation.version += 1;
    reservation.updatedAt = now;
    return this.buildDto(manager, reservation);
  }


  async consume(reservationId: string, actor: ActorContext): Promise<ReservationDto> {
    const current = await this.loadReservation(reservationId);
    if (current.status === 'CONSUMED' || current.status === 'RETURNED') {
      return this.buildDto(this.dataSource.manager, current);
    }
    if (current.status === 'RELEASED') {
      throw conflict(
        ErrorCodes.RESERVATION_STATE_CONFLICT,
        'Reservation đã được giải phóng, không thể xuất kho.',
      );
    }

    const now = new Date();
    return this.dataSource.transaction(async (manager) => {
      const reservation = await this.lockReservation(manager, reservationId);
      if (reservation.status === 'CONSUMED' || reservation.status === 'RETURNED') {
        return this.buildDto(manager, reservation);
      }
      if (reservation.status === 'RELEASED') {
        throw conflict(
          ErrorCodes.RESERVATION_STATE_CONFLICT,
          'Reservation đã được giải phóng, không thể xuất kho.',
        );
      }

      const items = await manager
        .getRepository(ReservationItemEntity)
        .find({ where: { reservationId } });
      const lines = items.map((item) => ({ productId: item.productId, quantity: item.quantity }));

      await this.stock.lockBalances(
        manager,
        lines.map((line) => line.productId),
      );
      await this.stock.assertNoInventoryLock(
        manager,
        lines.map((line) => line.productId),
        now,
      );
      await this.stock.applyDeltas(
        manager,
        lines.map((line) => ({
          productId: line.productId,
          onHandDelta: new Decimal(line.quantity).negated().toFixed(3),
          reservedDelta: new Decimal(line.quantity).negated().toFixed(3),
        })),
        now,
      );

      await manager.update(
        ReservationEntity,
        { id: reservationId },
        { status: 'CONSUMED', version: reservation.version + 1, updatedAt: now },
      );

      const write = await this.stock.writeOperation(manager, {
        sourceService: reservation.sourceService,
        sourceId: reservation.operationId,
        operationType: 'CONSUME',
        reservationId,
        result: { reservationId, consumedAt: now.toISOString() },
      });
      await this.stock.writeMovements(
        manager,
        write.operationId,
        lines.map((line) => ({
          productId: line.productId,
          movementType: 'CONSUME' as const,
          onHandDelta: new Decimal(line.quantity).negated().toFixed(3),
          reservedDelta: new Decimal(line.quantity).negated().toFixed(3),
          note: 'Chốt xuất kho',
        })),
        now,
      );
      await this.stock.emitStockUpdated(manager, {
        operationId: write.operationId,
        sourceService: reservation.sourceService,
        occurredAt: now,
        changes: lines.map((line) => ({
          productId: line.productId,
          movementType: 'CONSUME' as const,
          onHandDelta: new Decimal(line.quantity).negated().toFixed(3),
          reservedDelta: new Decimal(line.quantity).negated().toFixed(3),
        })),
      });

      await this.audit.record(
        {
          actorId: actor.id,
          action: 'reservation.consume',
          entityType: 'reservation',
          entityId: reservationId,
          result: 'SUCCESS',
        },
        manager,
      );

      reservation.status = 'CONSUMED';
      reservation.version += 1;
      reservation.updatedAt = now;
      return this.buildDto(manager, reservation);
    });
  }

  async returnToStock(
    reservationId: string,
    actor: ActorContext,
    conditions: ReturnLineConditionDto[] = [],
  ): Promise<ReservationDto> {
    const now = new Date();
    return this.dataSource.transaction(async manager => {
      const reservation = await this.lockReservation(manager, reservationId);
      if (reservation.status === 'RETURNED') return this.buildDto(manager, reservation);
      if (reservation.status !== 'CONSUMED' && reservation.status !== 'ACTIVE') throw conflict(ErrorCodes.RESERVATION_STATE_CONFLICT, 'Chỉ có thể nhập lại hàng từ reservation đang giữ hoặc đã xuất kho.');
      const items = await manager.getRepository(ReservationItemEntity).find({ where: { reservationId } });
      const lines = items.map(item => ({ productId: item.productId, quantity: item.quantity }));
      const conditionByProduct = this.normalizeReturnConditions(conditions, lines);
      const stillReserved = reservation.status === 'ACTIVE';
      const write = await this.stock.writeOperation(manager, {
        sourceService: reservation.sourceService,
        sourceId: reservation.operationId,
        operationType: 'RETURN_APPLY',
        reservationId,
        result: {
          reservationId,
          returnedAt: now.toISOString(),
          lines: lines.map(line => ({
            productId: line.productId,
            quantity: line.quantity,
            condition: stillReserved ? 'GOOD' : conditionByProduct.get(line.productId) ?? 'GOOD',
          })),
        },
      });
      if (!write.duplicate && stillReserved) {
        // Hàng chưa từng xuất kho (đơn còn giữ): chỉ giải phóng giữ hàng, không đụng on_hand.
        await this.stock.lockBalances(manager, lines.map(line => line.productId));
        await this.stock.applyDeltas(manager, lines.map(line => ({ productId: line.productId, onHandDelta: '0', reservedDelta: new Decimal(line.quantity).negated().toFixed(3) })), now);
        await this.stock.writeMovements(manager, write.operationId, lines.map(line => ({ productId: line.productId, movementType: 'RELEASE' as const, onHandDelta: '0', reservedDelta: new Decimal(line.quantity).negated().toFixed(3), note: 'Giải phóng giữ hàng khi hàng hoàn về kho' })), now);
        await this.stock.emitStockUpdated(manager, {
          operationId: write.operationId, sourceService: reservation.sourceService, occurredAt: now,
          changes: lines.map(line => ({ productId: line.productId, movementType: 'RELEASE' as const, onHandDelta: '0', reservedDelta: new Decimal(line.quantity).negated().toFixed(3) })),
        });
      } else if (!write.duplicate) {
        // Hàng đã xuất kho: phân loại đạt chuẩn (nhập lại tồn bán) và hư hỏng / lỗi thời (không nhập lại tồn bán).
        const goodLines = lines.filter(line => (conditionByProduct.get(line.productId) ?? 'GOOD') === 'GOOD');
        const damagedLines = lines.filter(line => (conditionByProduct.get(line.productId) ?? 'GOOD') !== 'GOOD');

        await this.stock.lockBalances(manager, lines.map(line => line.productId));
        if (goodLines.length > 0) {
          await this.stock.applyDeltas(manager, goodLines.map(line => ({ productId: line.productId, onHandDelta: line.quantity, reservedDelta: '0' })), now);
        }
        await this.stock.writeMovements(manager, write.operationId, [
          ...goodLines.map(line => ({ productId: line.productId, movementType: 'RETURN' as const, onHandDelta: line.quantity, reservedDelta: '0', note: 'Nhập lại hàng hoàn đạt chuẩn từ đơn giao thất bại' })),
          ...damagedLines.map(line => ({ productId: line.productId, movementType: 'ADJUSTMENT' as const, onHandDelta: '0', reservedDelta: '0', note: DAMAGED_RETURN_NOTE })),
        ], now);

        if (damagedLines.length > 0) {
          await manager.insert(DamagedReturnEntity, damagedLines.map(line => ({
            id: randomUUID(),
            reservationId,
            orderId: reservation.orderId,
            productId: line.productId,
            quantity: new Decimal(line.quantity).toFixed(3),
            condition: (conditionByProduct.get(line.productId) ?? 'DAMAGED') as DamagedReturnCondition,
            note: DAMAGED_RETURN_NOTE,
            createdAt: now,
          })));
        }

        if (goodLines.length > 0) {
          await this.stock.emitStockUpdated(manager, {
            operationId: write.operationId, sourceService: reservation.sourceService, occurredAt: now,
            changes: goodLines.map(line => ({ productId: line.productId, movementType: 'RETURN' as const, onHandDelta: line.quantity, reservedDelta: '0' })),
          });
        }
      }
      reservation.status = 'RETURNED';
      reservation.version += 1;
      reservation.updatedAt = now;
      await manager.save(reservation);
      await this.audit.record({ actorId: actor.id, action: 'reservation.return', entityType: 'reservation', entityId: reservationId, result: 'SUCCESS' }, manager);
      return this.buildDto(manager, reservation);
    });
  }

  async listDamagedReturns(query: ListDamagedReturnsQueryDto): Promise<ListResponse<DamagedReturnDto>> {
    const { page, pageSize, skip } = normalizePagination(query.page, query.pageSize);
    const builder = this.damagedReturns.createQueryBuilder('damaged');
    if (query.productId) {
      builder.andWhere('damaged.productId = :productId', { productId: query.productId });
    }
    if (query.condition) {
      builder.andWhere('damaged.condition = :condition', { condition: query.condition });
    }
    const [rows, total] = await builder
      .orderBy('damaged.createdAt', 'DESC')
      .skip(skip)
      .take(pageSize)
      .getManyAndCount();
    return listResponse(rows.map(toDamagedReturnDto), { page, pageSize, total });
  }

  private normalizeReturnConditions(
    conditions: ReturnLineConditionDto[],
    lines: { productId: string }[],
  ): Map<string, ReturnCondition> {
    const validProducts = new Set(lines.map(line => line.productId));
    const mapped = new Map<string, ReturnCondition>();
    for (const entry of conditions) {
      if (!validProducts.has(entry.productId)) {
        throw unprocessable(
          ErrorCodes.VALIDATION_ERROR,
          `Sản phẩm ${entry.productId} không thuộc phiếu hoàn này.`,
        );
      }
      mapped.set(entry.productId, entry.condition);
    }
    return mapped;
  }



  private async loadReservation(id: string): Promise<ReservationEntity> {
    const entity = await this.reservations.findOne({ where: { id } });
    if (!entity) {
      throw notFound('Không tìm thấy yêu cầu giữ hàng.');
    }
    return entity;
  }

  private async lockReservation(
    manager: EntityManager,
    id: string,
  ): Promise<ReservationEntity> {
    const entity = await manager
      .getRepository(ReservationEntity)
      .createQueryBuilder('reservation')
      .setLock('pessimistic_write')
      .where('reservation.id = :id', { id })
      .getOne();
    if (!entity) {
      throw notFound('Không tìm thấy yêu cầu giữ hàng.');
    }
    return entity;
  }

  private async buildDto(
    manager: EntityManager,
    reservation: ReservationEntity,
  ): Promise<ReservationDto> {
    const items = await manager
      .getRepository(ReservationItemEntity)
      .find({ where: { reservationId: reservation.id } });
    return toReservationDto(reservation, items);
  }

  private normalizeLines(lines: ReserveLineDto[]): { productId: string; quantity: string }[] {
    const seen = new Set<string>();
    const normalized = lines.map((line) => {
      if (seen.has(line.productId)) {
        throw unprocessable(
          ErrorCodes.PRODUCT_DUPLICATE,
          `Sản phẩm ${line.productId} xuất hiện nhiều lần trong yêu cầu giữ hàng.`,
        );
      }
      seen.add(line.productId);
      return { productId: line.productId, quantity: new Decimal(line.quantity).toFixed(3) };
    });
    return normalized.sort((a, b) => a.productId.localeCompare(b.productId));
  }

  private movementLines(lines: { productId: string; quantity: string }[]): MovementLine[] {
    return lines.map((line) => ({
      productId: line.productId,
      movementType: 'RESERVE' as const,
      onHandDelta: '0',
      reservedDelta: line.quantity,
      note: 'Giữ hàng',
    }));
  }
}
