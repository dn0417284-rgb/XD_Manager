import { IsBoolean, IsNotEmpty, IsString, MaxLength } from 'class-validator';
export class DecideRefundDto {
  @IsBoolean() approve!: boolean;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
