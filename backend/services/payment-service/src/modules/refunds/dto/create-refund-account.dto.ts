import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
export class CreateRefundAccountDto {
  @IsString() @IsNotEmpty() @MaxLength(100) bank!: string;
  @IsString() @Matches(/^[0-9]{6,34}$/) accountNumber!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) accountName!: string;
}
