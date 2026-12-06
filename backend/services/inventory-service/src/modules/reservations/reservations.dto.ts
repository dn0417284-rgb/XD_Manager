import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  POSITIVE_QUANTITY_MESSAGE,
  POSITIVE_QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';
import {
  RESERVATION_STATUSES,
  type ReservationEntity,
  type ReservationItemEntity,
  type ReservationStatus,
} from './reservations.entity';

// --- Request DTO -----------------------------------------------------------

export class ReserveLineDto {
  /** Mã sản phẩm: chấp nhận mã hàng có sẵn (XM-HT40...) hoặc UUID. */
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  productId!: string;

  @ToDecimalString()
  @IsString()
  @Matches(POSITIVE_QUANTITY_PATTERN, { message: POSITIVE_QUANTITY_MESSAGE })
  quantity!: string;
}

/** Lệnh giữ hàng nội bộ: operationId là khóa chống trùng (Sales retry không giữ kép). */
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

// --- Response DTO ----------------------------------------------------------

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
