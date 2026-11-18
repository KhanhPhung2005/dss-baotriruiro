import { SetMetadata } from '@nestjs/common';

export const ROLE_CODES = {
  OPERATOR: 'OPERATOR',
  TECHNICIAN: 'TECHNICIAN',
  RELIABILITY_EXPERT: 'RELIABILITY_EXPERT',
  MAINTENANCE_MANAGER: 'MAINTENANCE_MANAGER',
  PLANT_MANAGER: 'PLANT_MANAGER',
  SYSTEM_ADMIN: 'SYSTEM_ADMIN',
} as const;

export type RoleCode = (typeof ROLE_CODES)[keyof typeof ROLE_CODES];
export const ROLES_KEY = 'required_roles';
export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);
