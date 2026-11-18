export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'VERY_HIGH';

export interface ReadingRequirement {
  parameter: string;
  maxAgeHours: number;
}

export interface RuleConfig {
  versionPurpose: 'PROPOSED' | 'DEMO_ONLY';
  horizonDays: number;
  bands: Array<{ min: number; max: number; level: RiskLevel }>;
  safetyOverride: string;
  requiredReadings: ReadingRequirement[];
}

export interface ScoreInput {
  code: 'L' | 'C_SAFETY' | 'C_PRODUCTION' | 'C_FINANCIAL';
  score: number;
  evidence: string;
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
}

export const DEFAULT_BANDS: RuleConfig['bands'] = [
  { min: 1, max: 4, level: 'LOW' },
  { min: 5, max: 9, level: 'MEDIUM' },
  { min: 10, max: 16, level: 'HIGH' },
  { min: 17, max: 25, level: 'VERY_HIGH' },
];

export const SCORE_CODES = [
  'L',
  'C_SAFETY',
  'C_PRODUCTION',
  'C_FINANCIAL',
] as const;

export function calculateRisk(
  scores: ScoreInput[],
  bands = DEFAULT_BANDS,
  immediateDanger = false,
) {
  const values = new Map(scores.map((item) => [item.code, item.score]));
  if (values.size !== 4 || SCORE_CODES.some((code) => !values.has(code)))
    throw new Error('Cần đủ bốn tiêu chí L và ba chiều hậu quả');
  for (const value of values.values())
    if (!Number.isInteger(value) || value < 1 || value > 5)
      throw new Error('Điểm tiêu chí phải từ 1 đến 5');
  const l = values.get('L')!;
  const c = Math.max(
    values.get('C_SAFETY')!,
    values.get('C_PRODUCTION')!,
    values.get('C_FINANCIAL')!,
  );
  const r = l * c;
  const baseLevel = bands.find((band) => r >= band.min && r <= band.max)?.level;
  if (!baseLevel) throw new Error('Bộ quy tắc không phân loại được điểm R');
  const safetyOverride = values.get('C_SAFETY') === 5 || immediateDanger;
  const confidence = scores.some((item) => item.confidence === 'LOW')
    ? 'LOW'
    : scores.some((item) => item.confidence === 'MEDIUM')
      ? 'MEDIUM'
      : 'HIGH';
  return {
    l,
    c,
    r,
    baseLevel,
    finalPriority: safetyOverride ? 'SAFETY_IMMEDIATE' : baseLevel,
    safetyOverride,
    confidence,
  };
}

export function validateBands(bands: RuleConfig['bands']): boolean {
  if (bands.length !== 4) return false;
  const sorted = [...bands].sort((a, b) => a.min - b.min);
  const levels = new Set(sorted.map((item) => item.level));
  if (levels.size !== 4 || sorted[0].min !== 1 || sorted.at(-1)?.max !== 25)
    return false;
  return sorted.every(
    (item, index) =>
      Number.isInteger(item.min) &&
      Number.isInteger(item.max) &&
      item.max >= item.min &&
      (index === 0 || sorted[index - 1].max + 1 === item.min),
  );
}
