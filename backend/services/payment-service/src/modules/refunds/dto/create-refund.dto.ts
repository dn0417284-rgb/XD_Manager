import { IsInt, IsNotEmpty, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
export class CreateRefundDto {
  @IsString() @IsNotEmpty() @MaxLength(200) caseId!: string;
  @IsUUID() collectionId!: string;
  @IsUUID() accountId!: string;
  @IsInt() @Min(1) @Max(1000000000) amount!: number;
  @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
