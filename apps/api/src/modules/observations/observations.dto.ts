import { Type } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ReadingQueryDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) assetId!: string;
  @IsOptional() @IsString() @MaxLength(40) parameter?: string;
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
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

export class CreateReadingDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) assetId!: string;
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,39}$/) parameter!: string;
  @Type(() => Number)
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  value!: number;
  @IsString() @MaxLength(20) unit!: string;
  @IsISO8601() measuredAt!: string;
  @IsOptional() @IsIn(['VALID', 'SUSPECT']) quality?: 'VALID' | 'SUSPECT';
}
