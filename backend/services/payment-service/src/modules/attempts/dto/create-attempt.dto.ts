import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
export class CreateAttemptDto {
  @IsString() @IsNotEmpty() @MaxLength(64) requestId!: string;
}
