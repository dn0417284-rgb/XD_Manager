import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RefundCodDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  reference!: string;
}
