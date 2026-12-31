import { IsInt, IsNotEmpty, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class MomoRefundRequestDto {
  @IsUUID() orderId!: string;
  @IsInt() @Min(1_000) @Max(50_000_000) refundAmount!: number;
  @IsString() @IsNotEmpty() @MaxLength(500) description!: string;
}
