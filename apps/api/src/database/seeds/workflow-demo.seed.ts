import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { EntityManager } from 'typeorm';
import { writeAudit } from '../../common/audit';
import {
  calculateRisk,
  DEFAULT_BANDS,
  RuleConfig,
  ScoreInput,
} from '../../modules/risk/risk.logic';
import { AppDataSource } from '../data-source';

const RULE_VERSION = 'DEMO-PILOT-1';

interface DemoUser {
  id: string;
  username: string;
  password?: string;
}

interface DemoCase {
  assetCode: string;
  mode: string;
  temperature: number;
  scores: [number, number, number, number];
  notes: [string, string, string, string];
  incident?: string;
}

const cases: DemoCase[] = [
  {
    assetCode: 'DEMO-TB01',
    mode: 'Mòn ổ bi',
    temperature: 78,
    scores: [4, 2, 4, 4],
    notes: [
      '[DEMO] Rung và nhiệt tăng; chuyên gia giả định khả năng hỏng mức 4.',
      '[DEMO] Tình huống minh họa cần sơ cứu, hậu quả an toàn mức 2.',
      '[DEMO] Dừng dây chuyền giả định 12 đến dưới 48 giờ.',
      '[DEMO] Thiệt hại giả định 100 đến dưới 500 triệu đồng.',
    ],
    incident: '[DEMO] Ổ bi rung mạnh, đã dừng kiểm tra và khôi phục.',
  },
  {
    assetCode: 'DEMO-TB02',
    mode: 'Rò rỉ bơm',
    temperature: 48,
    scores: [2, 2, 3, 2],
    notes: [
      '[DEMO] Rò rỉ nhỏ, chuyên gia giả định khả năng hỏng mức 2.',
      '[DEMO] Tình huống minh họa có thể cần sơ cứu.',
      '[DEMO] Dừng bơm giả định 4 đến dưới 12 giờ.',
      '[DEMO] Chi phí giả định 5 đến dưới 20 triệu đồng.',
    ],
    incident: '[DEMO] Rò rỉ nhỏ tại phớt bơm, đã thay phớt và chạy thử.',
  },
  {
    assetCode: 'DEMO-TB03',
    mode: 'Lỗi mạch an toàn',
    temperature: 42,
    scores: [1, 5, 2, 2],
    notes: [
      '[DEMO] Lỗi ít xuất hiện, chuyên gia giả định khả năng hỏng mức 1.',
      '[DEMO] Mạch an toàn có thể không tác động khi cần; hậu quả an toàn mức 5.',
      '[DEMO] Dừng thiết bị giả định 1 đến dưới 4 giờ.',
      '[DEMO] Chi phí sửa chữa giả định 5 đến dưới 20 triệu đồng.',
    ],
  },
];

async function ensureUser(
  manager: EntityManager,
  username: string,
  employeeCode: string,
  name: string,
  roleCode: string,
): Promise<DemoUser> {
  const [existing] = (await manager.query(
    'SELECT id::text AS id, employee_code AS "employeeCode" FROM users WHERE username = $1',
    [username],
  )) as Array<{ id: string; employeeCode: string }>;
  if (existing) {
    if (existing.employeeCode !== employeeCode)
      throw new Error(
        `Tên đăng nhập ${username} đã được người dùng khác sử dụng`,
      );
    return { id: existing.id, username };
  }
  const password = randomBytes(21).toString('base64url');
  const hash = await argon2.hash(password, { type: argon2.argon2id });
  const [created] = (await manager.query(
    'INSERT INTO users(employee_code, name, username, password_hash) VALUES ($1, $2, $3, $4) RETURNING id::text AS id',
    [employeeCode, name, username, hash],
  )) as Array<{ id: string }>;
  const [role] = (await manager.query(
    'SELECT id::text AS id FROM roles WHERE code = $1',
    [roleCode],
  )) as Array<{ id: string }>;
  if (!role)
    throw new Error(`Thiếu vai trò ${roleCode}; hãy chạy npm run db:seed`);
  await manager.query(
    'INSERT INTO user_roles(user_id, role_id) VALUES ($1, $2)',
    [created.id, role.id],
  );
  return { id: created.id, username, password };
}

async function ensureRule(
  manager: EntityManager,
  expertId: string,
  approverId: string,
  now: Date,
): Promise<string> {
  const [existing] = (await manager.query(
    'SELECT id::text AS id, approved_at AS "approvedAt", classification_config AS config FROM rule_sets WHERE version = $1',
    [RULE_VERSION],
  )) as Array<{
    id: string;
    approvedAt: Date | null;
    config: RuleConfig & { demoScenario?: string };
  }>;
  if (existing) {
    if (
      !existing.approvedAt ||
      existing.config.demoScenario !== 'SEEDED_EXAMPLE'
    )
      throw new Error(
        `${RULE_VERSION} đã tồn tại nhưng không phải bản demo của lệnh này; không tự sửa dữ liệu người dùng`,
      );
    return existing.id;
  }
  const [source] = (await manager.query(
    'SELECT id::text AS id FROM rule_sets WHERE version = $1',
    ['DEMO-DRAFT-1'],
  )) as Array<{ id: string }>;
  if (!source)
    throw new Error('Thiếu bộ quy tắc mẫu; hãy chạy npm run db:seed');
  const criteria = (await manager.query(
    'SELECT code, name, criterion_group AS "group", scale_definition AS scale FROM risk_criteria WHERE rule_set_id = $1',
    [source.id],
  )) as Array<{ code: string; name: string; group: string; scale: string[] }>;
  if (criteria.length !== 4)
    throw new Error('Bộ quy tắc mẫu chưa đủ bốn tiêu chí');
  const approvedAt = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
  const config: RuleConfig = {
    versionPurpose: 'PROPOSED',
    horizonDays: 30,
    bands: DEFAULT_BANDS,
    safetyOverride: 'safety_consequence_5_or_immediate_danger',
    requiredReadings: [{ parameter: 'TEMP', maxAgeHours: 24 }],
  };
  const [created] = (await manager.query(
    `INSERT INTO rule_sets(version, effective_from, horizon_days, classification_config, approved_by, approved_at, created_at)
     VALUES ($1, $2, 30, $3::jsonb, $4, $2, $5) RETURNING id::text AS id`,
    [
      RULE_VERSION,
      approvedAt,
      JSON.stringify({ ...config, demoScenario: 'SEEDED_EXAMPLE' }),
      approverId,
      new Date(approvedAt.getTime() - 24 * 60 * 60 * 1000),
    ],
  )) as Array<{ id: string }>;
  for (const criterion of criteria)
    await manager.query(
      'INSERT INTO risk_criteria(rule_set_id, code, name, criterion_group, scale_definition) VALUES ($1, $2, $3, $4, $5::jsonb)',
      [
        created.id,
        criterion.code,
        criterion.name,
        criterion.group,
        JSON.stringify(criterion.scale),
      ],
    );
  await writeAudit(manager, expertId, 'RULE_SET', created.id, 'CREATE', null, {
    version: RULE_VERSION,
    demo: true,
  });
  await writeAudit(
    manager,
    approverId,
    'RULE_SET',
    created.id,
    'APPROVE',
    null,
    { version: RULE_VERSION, demo: true, effectiveFrom: approvedAt },
  );
  return created.id;
}

async function ensureReading(
  manager: EntityManager,
  assetId: string,
  expertId: string,
  value: number,
  measuredAt: Date,
) {
  const [existing] = (await manager.query(
    "SELECT id::text AS id, measured_at AS \"measuredAt\" FROM readings WHERE asset_id = $1 AND parameter = 'TEMP' AND source = 'DEMO' ORDER BY measured_at DESC, id DESC LIMIT 1",
    [assetId],
  )) as Array<{ id: string; measuredAt: Date }>;
  if (
    existing &&
    new Date(existing.measuredAt).getTime() >=
      measuredAt.getTime() - 20 * 60 * 60 * 1000
  )
    return existing;
  const [created] = (await manager.query(
    `INSERT INTO readings(asset_id, parameter, value, unit, measured_at, source, quality, confirmed_by, recorded_at)
     VALUES ($1, 'TEMP', $2, '°C', $3, 'DEMO', 'VALID', $4, $3)
     RETURNING id::text AS id, measured_at AS "measuredAt"`,
    [assetId, value, measuredAt, expertId],
  )) as Array<{ id: string; measuredAt: Date }>;
  await writeAudit(manager, expertId, 'READING', created.id, 'CREATE', null, {
    demo: true,
    assetId,
    parameter: 'TEMP',
    value,
  });
  return created;
}

async function ensureIncident(
  manager: EntityManager,
  modeId: string,
  expertId: string,
  description: string | undefined,
  now: Date,
): Promise<string | null> {
  if (!description) return null;
  const [existing] = (await manager.query(
    'SELECT id::text AS id FROM incidents WHERE failure_mode_id = $1 AND description = $2 LIMIT 1',
    [modeId, description],
  )) as Array<{ id: string }>;
  if (existing) return existing.id;
  const startedAt = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const restoredAt = new Date(startedAt.getTime() + 2 * 60 * 60 * 1000);
  const [created] = (await manager.query(
    `INSERT INTO incidents(failure_mode_id, started_at, restored_at, confirmed_loss_vnd, description, reported_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
    [modeId, startedAt, restoredAt, null, description, expertId],
  )) as Array<{ id: string }>;
  await writeAudit(manager, expertId, 'INCIDENT', created.id, 'CREATE', null, {
    demo: true,
    modeId,
    description,
  });
  return created.id;
}

async function ensureAssessment(
  manager: EntityManager,
  item: DemoCase,
  ruleId: string,
  expertId: string,
  now: Date,
) {
  const [mode] = (await manager.query(
    `SELECT f.id::text AS id, a.id::text AS "assetId" FROM failure_modes f JOIN assets a ON a.id = f.asset_id
     WHERE a.code = $1 AND f.description = $2 AND f.active LIMIT 1`,
    [item.assetCode, item.mode],
  )) as Array<{ id: string; assetId: string }>;
  if (!mode)
    throw new Error(
      `Thiếu dạng hỏng cho ${item.assetCode}; hãy chạy npm run db:seed`,
    );
  const cutoff = new Date(now.getTime() - 60 * 60 * 1000);
  const measuredAt = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const [existing] = (await manager.query(
    'SELECT id::text AS id FROM risk_assessments WHERE failure_mode_id = $1 AND rule_set_id = $2 LIMIT 1',
    [mode.id, ruleId],
  )) as Array<{ id: string }>;
  if (existing) return { id: existing.id, created: false };
  const reading = await ensureReading(
    manager,
    mode.assetId,
    expertId,
    item.temperature,
    measuredAt,
  );
  const incidentId = await ensureIncident(
    manager,
    mode.id,
    expertId,
    item.incident,
    now,
  );
  const codes = ['L', 'C_SAFETY', 'C_PRODUCTION', 'C_FINANCIAL'] as const;
  const scores: ScoreInput[] = codes.map((code, index) => ({
    code,
    score: item.scores[index],
    evidence: item.notes[index],
    confidence: 'MEDIUM',
  }));
  const result = calculateRisk(scores, DEFAULT_BANDS);
  const [created] = (await manager.query(
    `INSERT INTO risk_assessments(failure_mode_id, rule_set_id, data_cutoff_at, assessor_id,
      l, c, r, base_level, final_priority, safety_override, confidence, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'CONFIRMED') RETURNING id::text AS id`,
    [
      mode.id,
      ruleId,
      cutoff,
      expertId,
      result.l,
      result.c,
      result.r,
      result.baseLevel,
      result.finalPriority,
      result.safetyOverride,
      result.confidence,
    ],
  )) as Array<{ id: string }>;
  const criteria = (await manager.query(
    'SELECT id::text AS id, code FROM risk_criteria WHERE rule_set_id = $1',
    [ruleId],
  )) as Array<{ id: string; code: string }>;
  for (const score of scores) {
    const criterion = criteria.find((row) => row.code === score.code);
    if (!criterion) throw new Error(`Thiếu tiêu chí ${score.code}`);
    await manager.query(
      'INSERT INTO assessment_scores(assessment_id, criterion_id, score, evidence, confidence) VALUES ($1, $2, $3, $4, $5)',
      [created.id, criterion.id, score.score, score.evidence, score.confidence],
    );
  }
  await manager.query(
    `INSERT INTO assessment_sources(assessment_id, source_type, source_id, captured_at) VALUES ($1, 'READING', $2, $3)`,
    [created.id, reading.id, reading.measuredAt],
  );
  if (incidentId)
    await manager.query(
      `INSERT INTO assessment_sources(assessment_id, source_type, source_id, captured_at)
     SELECT $1, 'INCIDENT', id, started_at FROM incidents WHERE id = $2`,
      [created.id, incidentId],
    );
  await manager.query(
    `INSERT INTO assessment_sources(assessment_id, source_type, source_note, captured_at)
     VALUES ($1, 'MANUAL', $2, $3)`,
    [
      created.id,
      `[DEMO] Chấm điểm minh họa cho ${item.assetCode}; cần rà soát với dữ liệu nhà máy thực tế.`,
      cutoff,
    ],
  );
  const freshness = [
    {
      parameter: 'TEMP',
      maxAgeHours: 24,
      readingId: reading.id,
      latestAt: reading.measuredAt,
      status: 'FRESH',
    },
  ];
  await writeAudit(
    manager,
    expertId,
    'RISK_ASSESSMENT',
    created.id,
    'CREATE',
    null,
    {
      demo: true,
      status: 'DRAFT',
      cutoff,
      ruleSetId: ruleId,
      calculated: result,
      freshness,
    },
  );
  await writeAudit(
    manager,
    expertId,
    'RISK_ASSESSMENT',
    created.id,
    'CONFIRM',
    { status: 'DRAFT' },
    { demo: true, ...result },
  );
  if (result.safetyOverride) {
    const [alert] = (await manager.query(
      'SELECT id FROM alerts WHERE assessment_id = $1',
      [created.id],
    )) as Array<{ id: string }>;
    if (!alert)
      await manager.query(
        `INSERT INTO alerts(asset_id, assessment_id, severity, message)
       VALUES ($1, $2, 'URGENT', $3)`,
        [
          mode.assetId,
          created.id,
          `[DEMO] ${item.assetCode}: ưu tiên an toàn ngay; xác minh và áp dụng quy trình an toàn của đơn vị.`,
        ],
      );
  }
  return { id: created.id, created: true };
}

async function main(): Promise<void> {
  await AppDataSource.initialize();
  try {
    const now = new Date();
    const result = await AppDataSource.transaction(async (manager) => {
      const expert = await ensureUser(
        manager,
        'demo_expert',
        'DEMO-EXPERT',
        'Chuyên gia độ tin cậy demo',
        'RELIABILITY_EXPERT',
      );
      const approver = await ensureUser(
        manager,
        'demo_plant_manager',
        'DEMO-PLANT',
        'Quản lý nhà máy demo',
        'PLANT_MANAGER',
      );
      const ruleId = await ensureRule(manager, expert.id, approver.id, now);
      let created = 0;
      for (const item of cases)
        if (
          (await ensureAssessment(manager, item, ruleId, expert.id, now))
            .created
        )
          created++;
      return { expert, approver, created };
    });
    process.stdout.write(
      `Đã nạp dữ liệu DEMO: ${result.created} đánh giá mới, 3 thiết bị, số đo, sự cố, bộ quy tắc ${RULE_VERSION}.\n`,
    );
    for (const user of [result.expert, result.approver])
      if (user.password)
        process.stdout.write(
          `Tài khoản ${user.username}; mật khẩu một lần: ${user.password}\n`,
        );
    process.stdout.write(
      'Dữ liệu này là giả định minh họa, không dùng để quyết định bảo trì thực tế.\n',
    );
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Không nạp được DEMO: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
