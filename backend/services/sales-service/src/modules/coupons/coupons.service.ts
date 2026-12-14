import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CouponCustomerCounterEntity } from './coupon-customer-counter.entity';
import { allocateDiscount, calcDiscount, type QuoteLine } from './coupon-math.util';
import { CouponUsageEntity } from './coupon-usage.entity';
import { CouponEntity } from './coupon.entity';
import { normalizeCode, type CreateCouponDto, type UpdateCouponDto } from './coupons.dto';

const ineligible = (message: string) =>
  new UnprocessableEntityException({ code: 'COUPON_INELIGIBLE', message });
const limitReached = () =>
  new UnprocessableEntityException({ code: 'COUPON_LIMIT_REACHED', message: 'Mã đã hết lượt sử dụng.' });

@Injectable()
export class CouponsService {
  constructor(
    @InjectRepository(CouponEntity)
    private readonly couponRepo: Repository<CouponEntity>,
    @InjectRepository(CouponCustomerCounterEntity)
    private readonly counterRepo: Repository<CouponCustomerCounterEntity>,
    private readonly dataSource: DataSource,
  ) {}

  list() {
    return this.couponRepo.find({ order: { normalizedCode: 'ASC' } });
  }

  async create(input: CreateCouponDto, ownerId: string) {
    const { code, ...rest } = input;
    const id = randomUUID();
    try {
      await this.couponRepo.insert({ ...rest, id, normalizedCode: code, status: 'ACTIVE', createdBy: ownerId });
    } catch (error: any) {
      if (error?.driverError?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException({ code: 'COUPON_CODE_EXISTS', message: 'Mã đã tồn tại.' });
      }
      throw error;
    }
    return this.couponRepo.findOneByOrFail({ id });
  }

  async update(id: string, input: UpdateCouponDto) {
    const { expectedVersion, ...changes } = input;
    return this.dataSource.transaction(async (manager) => {
      const coupon = await this.lock(manager, id);
      if (coupon.version !== expectedVersion) {
        throw new ConflictException({ code: 'VERSION_CONFLICT', message: 'Mã đã được người khác sửa.' });
      }
      const next = { ...coupon, ...changes };
      if (next.endsAt <= next.startsAt) throw ineligible('endsAt phải sau startsAt.');
      if (next.totalLimit !== null && next.totalLimit < coupon.reservedCount + coupon.committedCount) {
        throw ineligible('totalLimit thấp hơn số lượt đã dùng và đang giữ.');
      }
      await manager.update(CouponEntity, { id }, { ...changes, version: coupon.version + 1 });
      return { ...next, version: coupon.version + 1 };
    });
  }

  /** Cho checkout: chỉ kiểm tra và tính, KHÔNG giữ lượt. */
  async evaluateForQuote(code: string, customerId: string, lines: QuoteLine[], now = new Date()) {
    const coupon = await this.couponRepo.findOneBy({ normalizedCode: normalizeCode(code) });
    if (!coupon) throw ineligible('Mã không tồn tại.');
    this.assertActive(coupon, now);

    const eligible = lines.reduce((sum, line) => (line.isPromotedItem ? sum : sum + line.amount), 0n);
    if (eligible === 0n) throw ineligible('Không có hàng nguyên giá để áp mã.');
    if (eligible < BigInt(coupon.minEligibleSubtotal)) throw ineligible('Chưa đạt giá trị tối thiểu.');

    const counter = await this.counterRepo.findOneBy({ couponId: coupon.id, customerId });
    this.assertLimits(coupon, counter);

    const discount = calcDiscount(
      coupon.type, BigInt(coupon.value), eligible,
      coupon.maxDiscount === null ? null : BigInt(coupon.maxDiscount),
    );
    return {
      couponId: coupon.id,
      code: coupon.normalizedCode,
      eligibleSubtotal: eligible,
      discount,
      allocations: allocateDiscount(lines, discount),
    };
  }

  /**
   * Giữ lượt. PHẢI gọi trong transaction tạo đơn, truyền manager của transaction đó.
   * Khóa dòng coupon nên hai đơn không thể cùng lấy lượt cuối.
   * order_id là UNIQUE: gọi lặp cho một đơn sẽ lỗi và rollback.
   */
  async reserve(
    manager: EntityManager,
    input: { couponId: string; customerId: string; orderId: string; discountAmount: bigint },
  ) {
    const { couponId, customerId, orderId } = input;
    const coupon = await this.lock(manager, couponId);
    this.assertActive(coupon, new Date());

    await manager.createQueryBuilder().insert().into(CouponCustomerCounterEntity)
      .values({ couponId, customerId }).orIgnore().updateEntity(false).execute();
    const counter = await manager.findOne(CouponCustomerCounterEntity, {
      where: { couponId, customerId }, lock: { mode: 'pessimistic_write' },
    });
    this.assertLimits(coupon, counter);

    await manager.insert(CouponUsageEntity, {
      id: randomUUID(), couponId, customerId, orderId,
      discountAmount: input.discountAmount.toString(), status: 'RESERVED',
    });
    await manager.increment(CouponEntity, { id: couponId }, 'reservedCount', 1);
    await manager.increment(CouponCustomerCounterEntity, { couponId, customerId }, 'reservedCount', 1);
  }

  /** Khi duyệt đơn. */
  commit(manager: EntityManager, orderId: string) {
    return this.settle(manager, orderId, 'COMMITTED');
  }

  /** Khi hủy hoặc hết hạn TRƯỚC khi duyệt. Lượt đã COMMITTED được giữ nguyên. */
  release(manager: EntityManager, orderId: string) {
    return this.settle(manager, orderId, 'RELEASED');
  }

  /** Trả true nếu có thay đổi. Gọi lặp lại không đếm hai lần. */
  private async settle(manager: EntityManager, orderId: string, target: 'COMMITTED' | 'RELEASED') {
    const found = await manager.findOneBy(CouponUsageEntity, { orderId });
    if (!found) return false; // đơn không dùng mã

    // Cùng thứ tự khóa với reserve (coupon trước) để tránh deadlock.
    await this.lock(manager, found.couponId);
    const usage = await manager.findOneOrFail(CouponUsageEntity, {
      where: { id: found.id }, lock: { mode: 'pessimistic_write' },
    });
    if (usage.status !== 'RESERVED') {
      if (target === 'COMMITTED' && usage.status === 'RELEASED') {
        throw new ConflictException({ code: 'COUPON_ALREADY_RELEASED', message: 'Lượt mã đã được nhả.' });
      }
      return false;
    }

    const now = new Date();
    await manager.update(CouponUsageEntity, { id: usage.id }, target === 'COMMITTED'
      ? { status: target, committedAt: now }
      : { status: target, releasedAt: now });

    const counter = { couponId: usage.couponId, customerId: usage.customerId };
    await manager.decrement(CouponEntity, { id: usage.couponId }, 'reservedCount', 1);
    await manager.decrement(CouponCustomerCounterEntity, counter, 'reservedCount', 1);
    if (target === 'COMMITTED') {
      await manager.increment(CouponEntity, { id: usage.couponId }, 'committedCount', 1);
      await manager.increment(CouponCustomerCounterEntity, counter, 'committedCount', 1);
    }
    return true;
  }

  private async lock(manager: EntityManager, id: string) {
    const coupon = await manager.findOne(CouponEntity, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!coupon) throw new NotFoundException('Không tìm thấy mã giảm giá.');
    return coupon;
  }

  private assertActive(coupon: CouponEntity, now: Date) {
    if (coupon.status !== 'ACTIVE' || now < coupon.startsAt || now > coupon.endsAt) {
      throw ineligible('Mã không còn hiệu lực.');
    }
  }

  private assertLimits(coupon: CouponEntity, counter: CouponCustomerCounterEntity | null) {
    const totalUsed = coupon.reservedCount + coupon.committedCount;
    const mine = counter ? counter.reservedCount + counter.committedCount : 0;
    if ((coupon.totalLimit !== null && totalUsed >= coupon.totalLimit) || mine >= coupon.perCustomerLimit) {
      throw limitReached();
    }
  }
}
