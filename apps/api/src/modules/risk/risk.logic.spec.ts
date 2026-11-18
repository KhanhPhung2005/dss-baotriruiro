import {
  calculateRisk,
  DEFAULT_BANDS,
  ScoreInput,
  validateBands,
} from './risk.logic';

function scores(
  l: number,
  safety: number,
  production: number,
  financial: number,
): ScoreInput[] {
  return [
    { code: 'L', score: l, evidence: 'Lịch sử kiểm tra', confidence: 'HIGH' },
    {
      code: 'C_SAFETY',
      score: safety,
      evidence: 'Biên bản an toàn',
      confidence: 'HIGH',
    },
    {
      code: 'C_PRODUCTION',
      score: production,
      evidence: 'Kế hoạch sản xuất',
      confidence: 'MEDIUM',
    },
    {
      code: 'C_FINANCIAL',
      score: financial,
      evidence: 'Chi phí đã xác nhận',
      confidence: 'HIGH',
    },
  ];
}

describe('risk calculation', () => {
  it('uses the maximum consequence and classifies L=4, C=4 as high', () => {
    expect(calculateRisk(scores(4, 2, 4, 4))).toMatchObject({
      l: 4,
      c: 4,
      r: 16,
      baseLevel: 'HIGH',
      finalPriority: 'HIGH',
      safetyOverride: false,
      confidence: 'MEDIUM',
    });
  });

  it('keeps R=5 while escalating safety consequence 5', () => {
    expect(calculateRisk(scores(1, 5, 2, 1))).toMatchObject({
      r: 5,
      baseLevel: 'MEDIUM',
      finalPriority: 'SAFETY_IMMEDIATE',
      safetyOverride: true,
    });
  });

  it('escalates immediate danger without altering the risk arithmetic', () => {
    const result = calculateRisk(scores(1, 1, 1, 1), DEFAULT_BANDS, true);
    expect(result.r).toBe(1);
    expect(result.finalPriority).toBe('SAFETY_IMMEDIATE');
  });

  it('rejects a rule configuration with a gap in the bands', () => {
    expect(validateBands(DEFAULT_BANDS)).toBe(true);
    expect(
      validateBands([
        { min: 1, max: 3, level: 'LOW' },
        ...DEFAULT_BANDS.slice(1),
      ]),
    ).toBe(false);
  });
});
