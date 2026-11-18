import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SCORE_CODES } from './risk.logic';

export class ReadingRequirementDto {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,39}$/) parameter!: string;
  @IsInt() @Min(1) @Max(8760) maxAgeHours!: number;
}

export class CreateRuleSetDto {
  @IsString() @Matches(/^[A-Za-z0-9._-]{3,30}$/) version!: string;
  @IsString() @Matches(/^[1-9]\d{0,18}$/) sourceRuleSetId!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ReadingRequirementDto)
  requiredReadings!: ReadingRequirementDto[];
}

export class UpdateRuleSetDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ReadingRequirementDto)
  requiredReadings!: ReadingRequirementDto[];
}

export class UpdateCriterionDto {
  @IsArray()
  @ArrayMinSize(5)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MinLength(2, { each: true })
  @MaxLength(250, { each: true })
  scaleDefinition!: string[];
}

export class ApproveRuleSetDto {
  @IsISO8601({ strict: true }) effectiveFrom!: string;
}

export class ScoreDto {
  @IsIn(SCORE_CODES) code!: (typeof SCORE_CODES)[number];
  @IsInt() @Min(1) @Max(5) score!: number;
  @IsString() @MinLength(5) @MaxLength(1000) evidence!: string;
  @IsIn(['LOW', 'MEDIUM', 'HIGH']) confidence!: 'LOW' | 'MEDIUM' | 'HIGH';
}

export class SourceDto {
  @IsIn(['READING', 'INCIDENT', 'MANUAL']) type!:
    'READING' | 'INCIDENT' | 'MANUAL';
  @IsOptional() @IsString() @Matches(/^[1-9]\d{0,18}$/) id?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class CreateAssessmentDto {
  @IsString() @Matches(/^[1-9]\d{0,18}$/) failureModeId!: string;
  @IsString() @Matches(/^[1-9]\d{0,18}$/) ruleSetId!: string;
  @IsISO8601({ strict: true }) dataCutoffAt!: string;
  @IsBoolean() @IsOptional() immediateDanger?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) dangerReason?: string;
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => ScoreDto)
  scores!: ScoreDto[];
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SourceDto)
  sources!: SourceDto[];
}

export class AssessmentQueryDto {
  @IsOptional() @IsString() @Matches(/^[1-9]\d{0,18}$/) assetId?: string;
  @IsOptional() @IsString() @Matches(/^[1-9]\d{0,18}$/) failureModeId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 30;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) offset = 0;
}
