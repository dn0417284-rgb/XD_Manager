import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';
export class CollectCodDto {
  @IsString() @IsNotEmpty() @MaxLength(200) reference!: string;
  @IsInt() @Min(1) @Max(1000000000) amount!: number;
}
