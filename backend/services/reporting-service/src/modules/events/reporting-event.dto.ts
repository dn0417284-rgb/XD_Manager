import { Type } from 'class-transformer';
import { IsArray, IsISO8601, IsInt, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';

export class StockChangeDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  productId!: string;

  @IsString()
  @MaxLength(30)
  movementType!: string;

  @IsString()
  @Matches(/^-?\d+(\.\d{1,3})?$/)
  onHandDelta!: string;

  @IsString()
  @Matches(/^-?\d+(\.\d{1,3})?$/)
  reservedDelta!: string;
}

export class ReportingEventDto {
  @IsString()
  @MaxLength(100)
  eventId!: string;

  @IsString()
  @MaxLength(100)
  type!: string;

  @IsString()
  @MaxLength(100)
  aggregateId!: string;

  @IsISO8601()
  occurredAt!: string;

  @IsInt()
  schemaVersion!: number;

  @IsString()
  @MaxLength(50)
  sourceService!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockChangeDto)
  changes!: StockChangeDto[];
}
