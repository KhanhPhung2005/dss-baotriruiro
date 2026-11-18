import { Request } from 'express';
import { RoleCode } from '../../common/roles';

export interface Principal {
  id: string;
  employeeCode: string;
  name: string;
  username: string;
  roles: RoleCode[];
}

export interface AuthenticatedRequest extends Request {
  principal: Principal;
}
