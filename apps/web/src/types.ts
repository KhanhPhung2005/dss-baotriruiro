export type RoleCode =
  | 'OPERATOR'
  | 'TECHNICIAN'
  | 'RELIABILITY_EXPERT'
  | 'MAINTENANCE_MANAGER'
  | 'PLANT_MANAGER'
  | 'SYSTEM_ADMIN';

export interface Principal {
  id: string;
  employeeCode: string;
  name: string;
  username: string;
  roles: RoleCode[];
}

export interface Asset {
  id: string;
  code: string;
  name: string;
  location: string;
  operatingSince: string | null;
  operatingHours: string;
  status: 'ACTIVE' | 'STOPPED' | 'RETIRED';
  ownerId: string | null;
  failureModeCount?: number;
  failureModes?: FailureMode[];
}

export interface FailureMode {
  id: string;
  assetId: string;
  description: string;
  cause: string | null;
  consequence: string | null;
  active: boolean;
}

export interface Reading {
  id: string;
  assetId: string;
  parameter: string;
  value: string;
  unit: string;
  measuredAt: string;
  source: string;
  quality: string;
  confirmedBy: string | null;
}

export interface Incident {
  id: string;
  failureModeId: string;
  failureMode?: string;
  assetId?: string;
  startedAt: string;
  restoredAt: string | null;
  confirmedLossVnd: string | null;
  description: string;
  reportedBy: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface ImportRow {
  rowNo: number;
  data: {
    code: string;
    name: string;
    location: string;
    operatingSince: string | null;
    operatingHours: number;
    status: string;
    failureMode: string | null;
  };
  errors: string[];
}

export interface ImportPreview {
  id: string;
  status: 'READY' | 'REJECTED' | 'IMPORTED';
  rowCount: number;
  invalidRowCount: number;
  rows: ImportRow[];
}

export interface UserRecord extends Principal {
  active: boolean;
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

export interface ReadingRequirement {
  parameter: string;
  maxAgeHours: number;
}

export interface RuleSet {
  id: string;
  version: string;
  horizonDays: number;
  classificationConfig: {
    versionPurpose: string;
    bands: Array<{ min: number; max: number; level: RiskLevel }>;
    requiredReadings?: ReadingRequirement[];
  };
  effectiveFrom: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  criteria?: Array<{
    id: string;
    code: string;
    name: string;
    scaleDefinition: string[];
  }>;
}

export interface Assessment {
  id: string;
  failureModeId: string;
  failureMode?: string;
  assetId: string;
  assetCode?: string;
  ruleSetId?: string;
  ruleVersion: string;
  dataCutoffAt: string;
  status:
    | 'WAITING_DATA'
    | 'DRAFT'
    | 'CONFIRMED'
    | 'SUPERSEDED'
    | 'EMERGENCY_ESCALATED';
  l: number | null;
  c: number | null;
  r: number | null;
  baseLevel: RiskLevel | null;
  finalPriority: string | null;
  safetyOverride: boolean;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  previousId?: string | null;
  scores?: Array<{
    code: string;
    name: string;
    score: number;
    evidence: string;
    confidence: string;
  }>;
  sources?: Array<{
    id: string;
    type: string;
    sourceId: string | null;
    note: string | null;
    capturedAt: string;
  }>;
  freshness?: Array<{
    parameter: string;
    maxAgeHours: number;
    latestAt: string | null;
    status: 'FRESH' | 'MISSING' | 'STALE';
  }>;
}

export interface RiskOverview {
  items: Array<{
    assetId: string;
    assetCode: string;
    assetName: string;
    location: string;
    incomplete: boolean;
    modes: Array<{
      failureModeId: string;
      failureMode: string;
      assessmentId: string | null;
      r: number | null;
      baseLevel: RiskLevel | null;
      safetyOverride: boolean | null;
    }>;
    governing: {
      assessmentId: string;
      l: number;
      c: number;
      r: number;
      baseLevel: RiskLevel;
      safetyOverride: boolean;
      failureMode: string;
    } | null;
  }>;
  totalAssets: number;
  incompleteAssets: number;
}

export interface RiskAlert {
  id: string;
  assetId: string;
  assetCode: string;
  assessmentId: string | null;
  severity: 'URGENT';
  status: 'NEW' | 'ACKNOWLEDGED' | 'IN_PROGRESS';
  message: string;
  detectedAt: string;
  acknowledgedAt: string | null;
}
