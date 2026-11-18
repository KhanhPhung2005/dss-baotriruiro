import {
  IsIn,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SensorReadingDto {
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  eventId!: string;
  @IsString()
  @Matches(/^[A-Za-z0-9._-]{2,30}$/)
  assetCode!: string;
  @IsString()
  @Matches(/^[A-Z][A-Z0-9_]{1,39}$/)
  parameter!: string;
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 6 })
  value!: number;
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  unit!: string;
  @IsISO8601() measuredAt!: string;
  @IsIn(['VALID', 'SUSPECT']) quality!: 'VALID' | 'SUSPECT';
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(150)
  calibrationReference?: string;
}
