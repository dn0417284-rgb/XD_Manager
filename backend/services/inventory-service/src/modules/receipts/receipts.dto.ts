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
  ValidateNested,
} from 'class-validator';
import {
  POSITIVE_QUANTITY_MESSAGE,
  POSITIVE_QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';



export class ApplyLineDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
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





export class ApplyStockDocumentDto {
  @IsUUID()
  operationId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  documentCode?: string;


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


  @IsOptional()
  @IsISO8601()
  confirmedAt?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ApplyLineDto)
  lines!: ApplyLineDto[];
}



export interface ApplyResultDto {
  readonly operationId: string;
  readonly status: 'APPLIED';
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly lines: { productId: string; quantity: string }[];
}
