import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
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
  MONEY_MESSAGE,
  MONEY_PATTERN,
  QUANTITY_MESSAGE,
  QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';
import {
  RECEIPT_STATUSES,
  type ReceiptEntity,
  type ReceiptItemEntity,
  type ReceiptStatus,
} from './receipts.entity';

// --- Request DTO -----------------------------------------------------------

export class ListReceiptsQueryDto {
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
  @IsIn(RECEIPT_STATUSES)
  status?: ReceiptStatus;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  /** Lọc [from, to) theo thời gian tạo; ISO 8601 UTC. */
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class ReceiptItemInputDto {
  /** Mã sản phẩm: chấp nhận mã hàng có sẵn (XM-HT40...) hoặc UUID. */
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  productId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  productName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(50)
  unitName!: string;

  @ToDecimalString()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  plannedQty!: string;

  /** Thực nhận; mặc định bằng plannedQty nếu không truyền. */
  @IsOptional()
  @ToDecimalString()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  acceptedQty?: string;

  @ToDecimalString()
  @IsString()
  @Matches(MONEY_PATTERN, { message: MONEY_MESSAGE })
  unitCost!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CreateReceiptDto {
  @IsUUID()
  supplierId!: string;

  /** Bỏ trống để hệ thống sinh mã PN-*. */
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
  @Type(() => ReceiptItemInputDto)
  items!: ReceiptItemInputDto[];
}

export class UpdateReceiptDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /** Thay toàn bộ dòng; chỉ áp dụng cho phiếu DRAFT. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReceiptItemInputDto)
  items?: ReceiptItemInputDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class ConfirmReceiptItemDto {
  @IsUUID()
  itemId!: string;

  @ToDecimalString()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  acceptedQty!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ConfirmReceiptDto {
  /** Chốt thực nhận theo dòng; bỏ trống thì dùng acceptedQty đang lưu. */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ConfirmReceiptItemDto)
  items?: ConfirmReceiptItemDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class CancelReceiptDto {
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

export interface ReceiptItemDto {
  readonly id: string;
  readonly receiptId: string;
  readonly productId: string;
  readonly productName: string;
  readonly unitName: string;
  readonly plannedQty: string;
  readonly acceptedQty: string;
  readonly unitCost: string;
  readonly lineTotal: string;
  readonly note: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ReceiptDto {
  readonly id: string;
  readonly code: string;
  readonly supplierId: string;
  readonly supplierCode: string;
  readonly supplierName: string;
  readonly status: ReceiptStatus;
  readonly note: string | null;
  readonly confirmedAt: string | null;
  readonly inventoryOperationId: string | null;
  readonly version: number;
  readonly createdBy: string | null;
  readonly confirmedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly items?: ReceiptItemDto[];
}

export interface ConfirmReceiptResultDto {
  readonly id: string;
  readonly operationId: string;
  readonly status: ReceiptStatus;
  readonly statusUrl: string;
}

export function toReceiptItemDto(entity: ReceiptItemEntity): ReceiptItemDto {
  return {
    id: entity.id,
    receiptId: entity.receiptId,
    productId: entity.productId,
    productName: entity.productName,
    unitName: entity.unitName,
    plannedQty: entity.plannedQty,
    acceptedQty: entity.acceptedQty,
    unitCost: entity.unitCost,
    lineTotal: entity.lineTotal,
    note: entity.note,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

export function toReceiptDto(
  entity: ReceiptEntity,
  items?: ReceiptItemEntity[],
): ReceiptDto {
  return {
    id: entity.id,
    code: entity.code,
    supplierId: entity.supplierId,
    supplierCode: entity.supplierCode,
    supplierName: entity.supplierName,
    status: entity.status,
    note: entity.note,
    confirmedAt: entity.confirmedAt ? entity.confirmedAt.toISOString() : null,
    inventoryOperationId: entity.inventoryOperationId,
    version: entity.version,
    createdBy: entity.createdBy,
    confirmedBy: entity.confirmedBy,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
    ...(items ? { items: items.map(toReceiptItemDto) } : {}),
  };
}
