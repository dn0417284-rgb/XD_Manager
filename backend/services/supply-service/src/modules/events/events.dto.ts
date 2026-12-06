import { Type } from 'class-transformer';
import {
  IsArray,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Một dòng hàng trong sự kiện inventory.receipt.applied do inventory-service phát. */
export class IncomingEventLineDto {
  @IsString()
  @MaxLength(36)
  productId!: string;

  @IsString()
  @MaxLength(50)
  quantity!: string;
}

/**
 * Phong bì sự kiện nội bộ service-to-service (docs/06-hop-dong-api.md).
 * eventId do nguồn phát sinh, phía nhận chống trùng theo (source, eventId).
 */
export class IncomingEventDto {
  @IsString()
  @MaxLength(100)
  eventId!: string;

  @IsString()
  @MaxLength(100)
  type!: string;

  @IsString()
  @MaxLength(36)
  aggregateId!: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @IsOptional()
  @IsInt()
  schemaVersion?: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  sourceService?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  documentCode?: string | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IncomingEventLineDto)
  lines?: IncomingEventLineDto[];
}

/** Xác nhận đã nhận sự kiện; duplicate = true nghĩa là đã xử lý trước đó. */
export class EventAckDto {
  eventId!: string;
  type!: string;
  processed!: boolean;
  duplicate!: boolean;
}
