import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  SUPPLIER_STATUSES,
  type SupplierEntity,
  type SupplierProductEntity,
  type SupplierStatus,
} from './suppliers.entity';

// --- Request DTO -----------------------------------------------------------

export class ListSuppliersQueryDto {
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
  @IsIn(SUPPLIER_STATUSES)
  status?: SupplierStatus;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;
}

export class CreateSupplierDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactName?: string;
}

export class UpdateSupplierDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  contactName?: string;

  /** Ngừng hợp tác chỉ chuyển INACTIVE, không xóa vật lý. */
  @IsOptional()
  @IsIn(SUPPLIER_STATUSES)
  status?: SupplierStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  expectedVersion?: number;
}

export class SupplierProductInputDto {
  /** Mã sản phẩm: chấp nhận mã hàng có sẵn (XM-HT40...) hoặc UUID. */
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  productId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  supplierSku?: string;
}

export class ReplaceSupplierProductsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SupplierProductInputDto)
  products!: SupplierProductInputDto[];
}

// --- Response DTO ----------------------------------------------------------

export interface SupplierDto {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly contactName: string | null;
  readonly status: SupplierStatus;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface SupplierProductDto {
  readonly productId: string;
  readonly supplierSku: string | null;
  readonly createdAt: string;
}

export function toSupplierDto(entity: SupplierEntity): SupplierDto {
  return {
    id: entity.id,
    code: entity.code,
    name: entity.name,
    phone: entity.phone,
    email: entity.email,
    address: entity.address,
    contactName: entity.contactName,
    status: entity.status,
    version: entity.version,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

export function toSupplierProductDto(entity: SupplierProductEntity): SupplierProductDto {
  return {
    productId: entity.productId,
    supplierSku: entity.supplierSku,
    createdAt: entity.createdAt.toISOString(),
  };
}
