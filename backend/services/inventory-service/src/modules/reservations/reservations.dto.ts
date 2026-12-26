import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  POSITIVE_QUANTITY_MESSAGE,
  POSITIVE_QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';
import {
  DAMAGED_RETURN_CONDITIONS,
  RESERVATION_STATUSES,
  type DamagedReturnCondition,
  type DamagedReturnEntity,
  type ReservationEntity,
  type ReservationItemEntity,
  type ReservationStatus,
} from './reservations.entity';

// Tình trạng hàng khi nhận hoàn về: đạt chuẩn (nhập lại tồn bán) hoặc hư hỏng / lỗi thời (không nhập lại tồn bán).
export const RETURN_CONDITIONS = ['GOOD', ...DAMAGED_RETURN_CONDITIONS] as const;
export type ReturnCondition = (typeof RETURN_CONDITIONS)[number];



export class ReserveLineDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  productId!: string;

  @ToDecimalString()
  @IsString()
  @Matches(POSITIVE_QUANTITY_PATTERN, { message: POSITIVE_QUANTITY_MESSAGE })
  quantity!: string;
}


export class ReserveDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderId?: string;

  @IsUUID()
  operationId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sourceService?: string;

  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  // Đơn chờ thanh toán online/chưa xác nhận: hệ thống tự đặt thời hạn giữ hàng mặc định.
  @IsOptional()
  @IsBoolean()
  requiresPayment?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  holdMinutes?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReserveLineDto)
  lines!: ReserveLineDto[];
}

export class ListReservationsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;

  @IsOptional()
  @IsIn(RESERVATION_STATUSES)
  status?: ReservationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderId?: string;
}



// Tình trạng hàng hoàn cho từng dòng sản phẩm khi nhân viên kho xác nhận nhận hàng về.
export class ReturnLineConditionDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  productId!: string;

  @IsIn(RETURN_CONDITIONS)
  condition!: ReturnCondition;
}

export class ReturnReservationDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnLineConditionDto)
  items?: ReturnLineConditionDto[];
}

export class ListDamagedReturnsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  productId?: string;

  @IsOptional()
  @IsIn(DAMAGED_RETURN_CONDITIONS)
  condition?: DamagedReturnCondition;
}

export interface ReservationItemDto {
  readonly productId: string;
  readonly quantity: string;
}

export interface ReservationDto {
  readonly id: string;
  readonly orderId: string | null;
  readonly operationId: string;
  readonly sourceService: string;
  readonly status: ReservationStatus;
  readonly expiresAt: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items: ReservationItemDto[];
}

export function toReservationDto(
  entity: ReservationEntity,
  items: ReservationItemEntity[],
): ReservationDto {
  return {
    id: entity.id,
    orderId: entity.orderId,
    operationId: entity.operationId,
    sourceService: entity.sourceService,
    status: entity.status,
    expiresAt: entity.expiresAt ? entity.expiresAt.toISOString() : null,
    version: entity.version,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
    items: items
      .map((item) => ({ productId: item.productId, quantity: item.quantity }))
      .sort((a, b) => a.productId.localeCompare(b.productId)),
  };
}

export interface DamagedReturnDto {
  readonly id: string;
  readonly reservationId: string | null;
  readonly orderId: string | null;
  readonly productId: string;
  readonly quantity: string;
  readonly condition: DamagedReturnCondition;
  readonly note: string | null;
  readonly createdAt: string;
}

export function toDamagedReturnDto(entity: DamagedReturnEntity): DamagedReturnDto {
  return {
    id: entity.id,
    reservationId: entity.reservationId,
    orderId: entity.orderId,
    productId: entity.productId,
    quantity: entity.quantity,
    condition: entity.condition,
    note: entity.note,
    createdAt: entity.createdAt.toISOString(),
  };
}
