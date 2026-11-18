import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ThresholdDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) assetId!: string;
  @IsString() @Matches(/^[1-9]\d{0,18}$/) failureModeId!: string;
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,39}$/) parameter!: string;
  @IsString() @MinLength(1) @MaxLength(20) unit!: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  minValue?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  maxValue?: number;
  @IsIn(['HIGH', 'URGENT']) severity!: 'HIGH' | 'URGENT';
}

export class ReviewAnomalyDto {
  @IsString() @MinLength(10) @MaxLength(1000) reason!: string;
}
