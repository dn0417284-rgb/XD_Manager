import { Type } from 'class-transformer';
import { Decimal } from 'decimal.js';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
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
  QUANTITY_MESSAGE,
  QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';
import {
  COUNT_STATUSES,
  type CountStatus,
  type StockCountEntity,
  type StockCountItemEntity,
} from './counts.entity';

// --- Request DTO -----------------------------------------------------------

export class CountLineInputDto {
  @IsUUID()
  productId!: string;

  /** Số đếm thực tế; có thể bỏ trống khi mở phiếu rồi cập nhật sau. */
  @IsOptional()
  @ToDecimalString()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  countedQty?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class CreateCountDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  code?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CountLineInputDto)
  lines!: CountLineInputDto[];
}

export class UpdateCountDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CountLineInputDto)
  lines!: CountLineInputDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class ListCountsQueryDto {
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
  @IsIn(COUNT_STATUSES)
  status?: CountStatus;

  /** Tìm gần đúng theo mã phiếu, mã định danh hoặc ghi chú (LIKE %q%). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;
}

export class CountActionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

// --- Response DTO ----------------------------------------------------------

export interface CountItemDto {
  readonly productId: string;
  readonly systemQty: string;
  readonly countedQty: string | null;
  readonly difference: string | null;
  readonly reason: string | null;
}

export interface CountDto {
  readonly id: string;
  readonly code: string;
  readonly status: CountStatus;
  readonly note: string | null;
  readonly countedAt: string | null;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly appliedAt: string | null;
  readonly operationId: string | null;
  readonly version: number;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items: CountItemDto[];
}

export interface ApplyCountResultDto {
  readonly id: string;
  readonly status: CountStatus;
  readonly operationId: string;
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly lines: { productId: string; delta: string }[];
}

export function toCountItemDto(entity: StockCountItemEntity): CountItemDto {
  const counted = entity.countedQty;
  const difference =
    counted === null
      ? null
      : new Decimal(counted).minus(new Decimal(entity.systemQty)).toFixed(3);
  return {
    productId: entity.productId,
    systemQty: entity.systemQty,
    countedQty: counted,
    difference,
    reason: entity.reason,
  };
}

export function toCountDto(
  entity: StockCountEntity,
  items: StockCountItemEntity[],
): CountDto {
  return {
    id: entity.id,
    code: entity.code,
    status: entity.status,
    note: entity.note,
    countedAt: entity.countedAt ? entity.countedAt.toISOString() : null,
    approvedBy: entity.approvedBy,
    approvedAt: entity.approvedAt ? entity.approvedAt.toISOString() : null,
    appliedAt: entity.appliedAt ? entity.appliedAt.toISOString() : null,
    operationId: entity.operationId,
    version: entity.version,
    createdBy: entity.createdBy,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
    items: items
      .map(toCountItemDto)
      .sort((a, b) => a.productId.localeCompare(b.productId)),
  };
}
