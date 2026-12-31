import { IsIn, IsInt, IsString, MaxLength } from "class-validator";

export class SandboxResultDto {
  @IsString() @MaxLength(64) requestId!: string;
  @IsString() @MaxLength(200) orderId!: string;
  @IsInt() amount!: number;
  @IsIn([0, 1006]) resultCode!: 0 | 1006;
}
