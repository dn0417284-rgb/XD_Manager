import { IsInt, IsNotEmpty, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
export class CreateSettlementDto {
  @IsUUID() collectionId!: string;
  @IsString() @IsNotEmpty() @MaxLength(200) reference!: string;
  @IsInt() @Min(0) @Max(1000000000) fee!: number;
  @IsInt() @Min(0) @Max(1000000000) netAmount!: number;
}
