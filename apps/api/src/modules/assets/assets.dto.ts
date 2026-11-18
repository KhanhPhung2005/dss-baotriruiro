import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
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

const assetStatuses = ['ACTIVE', 'STOPPED', 'RETIRED'] as const;
export type AssetStatus = (typeof assetStatuses)[number];

export class AssetQueryDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(assetStatuses) status?: AssetStatus;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  @Max(100)
  limit = 20;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(0)
  offset = 0;
}

export class CreateAssetDto {
  @IsString() @Matches(/^[A-Za-z0-9._-]{2,30}$/) code!: string;
  @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsString() @MinLength(2) @MaxLength(150) location!: string;
  @IsOptional() @IsISO8601({ strict: true }) operatingSince?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999999999.99)
  operatingHours?: number;
  @IsOptional() @IsIn(assetStatuses) status?: AssetStatus;
  @IsOptional() @IsString() @Matches(/^[1-9]\d{0,18}$/) ownerId?: string;
}

export class UpdateAssetDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(150) location?: string;
  @IsOptional() @IsISO8601({ strict: true }) operatingSince?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(999999999999.99)
  operatingHours?: number;
  @IsOptional() @IsIn(assetStatuses) status?: AssetStatus;
  @IsOptional() @IsString() @Matches(/^[1-9]\d{0,18}$/) ownerId?: string;
}

export class CreateFailureModeDto {
  @IsString() @MinLength(3) @MaxLength(250) description!: string;
  @IsOptional() @IsString() @MaxLength(250) cause?: string;
  @IsOptional() @IsString() @MaxLength(300) consequence?: string;
}

export class UpdateFailureModeDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(250) description?: string;
  @IsOptional() @IsString() @MaxLength(250) cause?: string;
  @IsOptional() @IsString() @MaxLength(300) consequence?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
