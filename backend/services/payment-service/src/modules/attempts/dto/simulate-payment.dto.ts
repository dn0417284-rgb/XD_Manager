import { IsInt, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';
export class SimulatePaymentDto {
  @IsString() @IsNotEmpty() @MaxLength(200) transactionId!: string;
  @ValidateIf((_object, value) => value !== undefined) @IsInt() resultCode?: number;
}
