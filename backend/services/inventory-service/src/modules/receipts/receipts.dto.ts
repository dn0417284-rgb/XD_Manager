import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  POSITIVE_QUANTITY_MESSAGE,
  POSITIVE_QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';

// --- Request DTO -----------------------------------------------------------

export class ApplyLineDto {
  /** Mã sản phẩm: chấp nhận mã hàng có sẵn (XM-HT40...) hoặc UUID. */
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  productId!: string;

  @ToDecimalString()
  @IsString()
  @Matches(POSITIVE_QUANTITY_PATTERN, { message: POSITIVE_QUANTITY_MESSAGE })
  quantity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  productName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  unitName?: string;
}

/**
 * Lệnh cộng/trừ tồn từ dịch vụ khác (Supply gửi phiếu nhập; Shipping/Returns gửi hàng hoàn).
 * operationId là khóa chống trùng: retry cùng operationId không cộng/trừ kho kép.
 */
export class ApplyStockDocumentDto {
  @IsUUID()
  operationId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  documentCode?: string;

  /** Bí danh tương thích payload của Supply (receiptCode). */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  receiptCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  supplierId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  sourceRef?: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  /** Bí danh tương thích payload của Supply (confirmedAt). */
  @IsOptional()
  @IsISO8601()
  confirmedAt?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApplyLineDto)
  lines!: ApplyLineDto[];
}

// --- Response DTO ----------------------------------------------------------

export interface ApplyResultDto {
  readonly operationId: string;
  readonly status: 'APPLIED';
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly lines: { productId: string; quantity: string }[];
}
