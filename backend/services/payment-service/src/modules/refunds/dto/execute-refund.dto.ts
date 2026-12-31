import { IsBoolean, ValidateIf } from 'class-validator';
export class ExecuteRefundDto {
  @ValidateIf((_object, value) => value !== undefined) @IsBoolean() fail?: boolean;
}
