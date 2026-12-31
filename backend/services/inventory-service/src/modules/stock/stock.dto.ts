import { Transform, Type } from 'class-transformer';
import { Decimal } from 'decimal.js';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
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
  QUANTITY_MESSAGE,
  QUANTITY_PATTERN,
  ToDecimalString,
} from '../../common/validators';
import {
  MOVEMENT_TYPES,
  type MovementType,
  type StockBalanceEntity,
  type StockMovementEntity,
} from './stock.entity';



export class ListBalancesQueryDto {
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
  @MaxLength(100)
  productId?: string;


  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  lowStock?: boolean;
}

export class SetMinStockDto {
  @ToDecimalString()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  minStock!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class ListMovementsQueryDto {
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
  @MaxLength(100)
  productId?: string;

  @IsOptional()
  @IsUUID()
  operationId?: string;

  @IsOptional()
  @IsIn(MOVEMENT_TYPES)
  movementType?: MovementType;


  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class OpeningLineDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  productId!: string;

  @ToDecimalString()
  @IsString()
  @Matches(POSITIVE_QUANTITY_PATTERN, { message: POSITIVE_QUANTITY_MESSAGE })
  quantity!: string;


  @IsOptional()
  @ToDecimalString()
  @IsString()
  @Matches(QUANTITY_PATTERN, { message: QUANTITY_MESSAGE })
  minStock?: string;
}

export class CreateOpeningDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => OpeningLineDto)
  lines!: OpeningLineDto[];
}



export interface StockBalanceDto {
  readonly productId: string;
  readonly onHand: string;
  readonly reserved: string;
  readonly available: string;
  readonly minStock: string;
  readonly lowStock: boolean;
  readonly version: number;
  readonly updatedAt: string;
}

export interface StockMovementDto {
  readonly id: string;
  readonly operationId: string;
  readonly productId: string;
  readonly movementType: MovementType;
  readonly onHandDelta: string;
  readonly reservedDelta: string;
  readonly note: string | null;
  readonly occurredAt: string;
}

export interface OpeningResultDto {
  readonly operationId: string;
  readonly applied: boolean;
  readonly duplicate: boolean;
  readonly lines: { productId: string; quantity: string; minStock: string | null }[];
}


export interface LegacyStockDto {
  readonly productId: string;
  readonly onHand: string;
  readonly reserved: string;
  readonly available: string;
  readonly minStock: string;
  readonly lowStock: boolean;
}




function availableOf(entity: Pick<StockBalanceEntity, 'onHand' | 'reserved'>): string {
  return new Decimal(entity.onHand).minus(new Decimal(entity.reserved)).toFixed(3);
}


export function isLowStock(
  entity: Pick<StockBalanceEntity, 'onHand' | 'reserved' | 'minStock'>,
): boolean {
  const minStock = new Decimal(entity.minStock);
  if (minStock.lte(0)) {
    return false;
  }
  return new Decimal(availableOf(entity)).lte(minStock);
}

export function toBalanceDto(entity: StockBalanceEntity): StockBalanceDto {
  return {
    productId: entity.productId,
    onHand: new Decimal(entity.onHand).toFixed(3),
    reserved: new Decimal(entity.reserved).toFixed(3),
    available: availableOf(entity),
    minStock: new Decimal(entity.minStock).toFixed(3),
    lowStock: isLowStock(entity),
    version: entity.version,
    updatedAt: entity.updatedAt.toISOString(),
  };
}

export function toLegacyStockDto(entity: StockBalanceEntity): LegacyStockDto {
  return {
    productId: entity.productId,
    onHand: new Decimal(entity.onHand).toFixed(3),
    reserved: new Decimal(entity.reserved).toFixed(3),
    available: availableOf(entity),
    minStock: new Decimal(entity.minStock).toFixed(3),
    lowStock: isLowStock(entity),
  };
}

export function toMovementDto(entity: StockMovementEntity): StockMovementDto {
  return {
    id: entity.id,
    operationId: entity.operationId,
    productId: entity.productId,
    movementType: entity.movementType,
    onHandDelta: new Decimal(entity.onHandDelta).toFixed(3),
    reservedDelta: new Decimal(entity.reservedDelta).toFixed(3),
    note: entity.note,
    occurredAt: entity.occurredAt.toISOString(),
  };
}
