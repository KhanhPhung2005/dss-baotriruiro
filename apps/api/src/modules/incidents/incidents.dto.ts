import { Type } from 'class-transformer';
import {
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class IncidentQueryDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) assetId!: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  @Max(100)
  limit = 50;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(0)
  offset = 0;
}

export class CreateIncidentDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) failureModeId!: string;
  @IsISO8601() startedAt!: string;
  @IsOptional() @IsISO8601() restoredAt?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  confirmedLossVnd?: number;
  @IsString() @MinLength(5) @MaxLength(500) description!: string;
}

export class UpdateIncidentDto {
  @IsOptional() @IsISO8601() restoredAt?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  confirmedLossVnd?: number;
  @IsOptional() @IsString() @MinLength(5) @MaxLength(500) description?: string;
}
