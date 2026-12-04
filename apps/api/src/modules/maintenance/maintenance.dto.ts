import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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
  ValidateNested,
} from 'class-validator';

const id = /^[1-9]\d{0,18}$/;

export class MaterialDto {
  @IsString() @Matches(/^[A-Za-z0-9._-]{2,30}$/) code!: string;
  @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsString() @MinLength(1) @MaxLength(20) unit!: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  referencePriceVnd?: number;
}

export class StockMovementDto {
  @IsString() @Matches(id) materialId!: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 3 }) quantityDelta!: number;
  @IsString() @MinLength(3) @MaxLength(100) reason!: string;
}

export class MaterialRequirementDto {
  @IsString() @Matches(id) materialId!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity!: number;
}

export class SkillRequirementDto {
  @IsString() @Matches(id) skillId!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  hours!: number;
}

export class SkillDto {
  @IsString() @Matches(/^[A-Za-z0-9._-]{2,30}$/) code!: string;
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
}

export class UserSkillDto {
  @IsString() @Matches(id) userId!: string;
  @IsString() @Matches(id) skillId!: string;
  @IsOptional() @IsISO8601() validUntil?: string;
}

export class AvailabilityDto {
  @IsString() @Matches(id) userId!: string;
  @IsISO8601() startAt!: string;
  @IsISO8601() endAt!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  availableHours!: number;
}

export class WindowDto {
  @IsString() @Matches(id) assetId!: string;
  @IsISO8601() startAt!: string;
  @IsISO8601() endAt!: string;
}

export class OptionDto {
  @IsString() @Matches(id) assessmentId!: string;
  @IsString() @MinLength(3) @MaxLength(150) name!: string;
  @IsIn(['INSPECT', 'REPAIR', 'REPLACE', 'MONITOR']) optionType!:
    'INSPECT' | 'REPAIR' | 'REPLACE' | 'MONITOR';
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  plannedCostVnd!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  downtimeCostVnd!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  labourHours!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  downtimeHours!: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  probabilityBefore?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  probabilityAfter?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  failureLossVnd?: number;
  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  probabilitySource?: string;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  @Max(5)
  residualL?: number;
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  @Max(5)
  residualC?: number;
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  assumptions?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => MaterialRequirementDto)
  materials?: MaterialRequirementDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SkillRequirementDto)
  skills?: SkillRequirementDto[];
}

export class RequestDto {
  @IsString() @Matches(id) assetId!: string;
  @IsString() @MinLength(10) @MaxLength(2000) description!: string;
  @IsOptional() @IsISO8601() dueAt?: string;
}

export class RequestVersionDto {
  @IsString() @Matches(id) selectedOptionId!: string;
  @IsISO8601() proposedStart!: string;
  @IsISO8601() proposedEnd!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  budgetLimitVnd!: number;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class DecisionDto {
  @IsIn(['APPROVED', 'RETURNED', 'REJECTED']) outcome!:
    'APPROVED' | 'RETURNED' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsOptional() @IsISO8601() riskAcceptanceUntil?: string;
}

export class RiskAcceptanceDto {
  @IsISO8601() until!: string;
  @IsString() @MinLength(10) @MaxLength(1000) reason!: string;
}

export class AssignmentDto {
  @IsString() @Matches(id) userId!: string;
  @IsString() @MinLength(2) @MaxLength(80) workRole!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  plannedHours!: number;
}

export class CompleteWorkDto {
  @IsString() @MinLength(10) @MaxLength(3000) description!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  actualLabourCostVnd!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  actualOtherCostVnd!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  actualDowntimeHours!: number;
}

export class AcceptanceDto {
  @IsBoolean() passed!: boolean;
  @IsString() @MinLength(10) @MaxLength(2000) evidence!: string;
  @IsOptional() @IsString() @Matches(id) postAssessmentId?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => MaterialUsedDto)
  materialsUsed?: MaterialUsedDto[];
}

export class MaterialUsedDto {
  @IsString() @Matches(id) materialId!: string;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity!: number;
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitPriceVnd!: number;
}

export class ReportQueryDto {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
}

export class CreateOperatingPeriodDto {
  @IsString() @Matches(/^[1-9][0-9]*$/) assetId!: string;
  @IsISO8601() periodStart!: string;
  @IsISO8601() periodEnd!: string;
  @Type(() => Number) @IsNumber() @Min(0) operatingHours!: number;
  @IsOptional() @IsString() notes?: string;
}
