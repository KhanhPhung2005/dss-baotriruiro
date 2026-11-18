import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ROLE_CODES, RoleCode } from '../../common/roles';

const roleCodes = Object.values(ROLE_CODES);

export class CreateUserDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{2,30}$/)
  employeeCode!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9._-]{3,80}$/)
  username!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsIn(roleCodes, { each: true })
  roles!: RoleCode[];
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(roleCodes, { each: true })
  roles?: RoleCode[];
}
