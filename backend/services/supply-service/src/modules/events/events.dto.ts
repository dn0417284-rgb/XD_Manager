import { Type } from "class-transformer";
import {
  IsArray,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from "class-validator";

export class IncomingEventLineDto {
  @IsString()
  @MaxLength(32)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  productId!: string;

  @IsString()
  @MaxLength(50)
  quantity!: string;
}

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


export class EventAckDto {
  eventId!: string;
  type!: string;
  processed!: boolean;
  duplicate!: boolean;
}
