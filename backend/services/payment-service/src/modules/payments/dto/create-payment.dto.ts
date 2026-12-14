import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
export class CreatePaymentDto {
  @IsString() @IsNotEmpty() @MaxLength(200) orderId!: string;
  @IsString() @IsNotEmpty() @MaxLength(200) customerId!: string;
  @IsInt() @Min(1) @Max(1000000000) amount!: number;
  @IsIn(["MOMO", "COD"]) method!: "MOMO" | "COD";
}
