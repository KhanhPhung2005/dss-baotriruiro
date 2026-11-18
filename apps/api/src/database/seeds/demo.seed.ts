import { AppDataSource } from '../data-source';

const roles = [
  ['OPERATOR', 'Nhân viên vận hành'],
  ['TECHNICIAN', 'Kỹ thuật viên'],
  ['RELIABILITY_EXPERT', 'Chuyên gia độ tin cậy'],
  ['MAINTENANCE_MANAGER', 'Trưởng bảo trì'],
  ['PLANT_MANAGER', 'Quản lý nhà máy'],
  ['SYSTEM_ADMIN', 'Quản trị hệ thống'],
] as const;

async function seed(): Promise<void> {
  await AppDataSource.initialize();
  try {
    await AppDataSource.transaction(async (manager) => {
      for (const [code, name] of roles) {
        await manager.query(
          'INSERT INTO roles(code, name) VALUES ($1, $2) ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name',
          [code, name],
        );
      }

      const classification = {
        versionPurpose: 'DEMO_ONLY',
        horizonDays: 30,
        bands: [
          { min: 1, max: 4, level: 'LOW' },
          { min: 5, max: 9, level: 'MEDIUM' },
          { min: 10, max: 16, level: 'HIGH' },
          { min: 17, max: 25, level: 'VERY_HIGH' },
        ],
        safetyOverride: 'safety_consequence_5_or_immediate_danger',
        responseTargets: {
          LOW: '30 days',
          MEDIUM: '14 days',
          HIGH: '72 hours',
          VERY_HIGH: 'same shift',
        },
      };
      await manager.query(
        `INSERT INTO rule_sets(version, horizon_days, classification_config)
         VALUES ($1, 30, $2::jsonb)
         ON CONFLICT (version) DO NOTHING`,
        ['DEMO-DRAFT-1', JSON.stringify(classification)],
      );
      const [rule] = await manager.query(
        'SELECT id FROM rule_sets WHERE version = $1',
        ['DEMO-DRAFT-1'],
      );

      const criteria = [
        {
          code: 'L',
          name: 'Khả năng hỏng',
          group: 'L',
          scale: [
            'p < 1%',
            '1% ≤ p < 5%',
            '5% ≤ p < 15%',
            '15% ≤ p < 35%',
            '35% ≤ p ≤ 100%',
          ],
        },
        {
          code: 'C_SAFETY',
          name: 'Hậu quả an toàn',
          group: 'C',
          scale: [
            'Không gây thương tích',
            'Sơ cứu',
            'Cần điều trị y tế',
            'Chấn thương nghiêm trọng',
            'Nguy cơ tử vong',
          ],
        },
        {
          code: 'C_PRODUCTION',
          name: 'Hậu quả dừng sản xuất',
          group: 'C',
          scale: [
            'Dưới 1 giờ',
            '1 đến dưới 4 giờ',
            '4 đến dưới 12 giờ',
            '12 đến dưới 48 giờ',
            'Từ 48 giờ',
          ],
        },
        {
          code: 'C_FINANCIAL',
          name: 'Hậu quả tài chính',
          group: 'C',
          scale: [
            'Dưới 5 triệu VND',
            '5 đến dưới 20 triệu VND',
            '20 đến dưới 100 triệu VND',
            '100 đến dưới 500 triệu VND',
            'Từ 500 triệu VND',
          ],
        },
      ];
      for (const criterion of criteria) {
        await manager.query(
          `INSERT INTO risk_criteria(rule_set_id, code, name, criterion_group, scale_definition)
           VALUES ($1, $2, $3, $4, $5::jsonb)
           ON CONFLICT (rule_set_id, code) DO NOTHING`,
          [
            rule.id,
            criterion.code,
            criterion.name,
            criterion.group,
            JSON.stringify(criterion.scale),
          ],
        );
      }

      const assets = [
        ['DEMO-TB01', 'Động cơ dây chuyền A', 'Dây chuyền A', 'Mòn ổ bi'],
        ['DEMO-TB02', 'Bơm tuần hoàn', 'Khu vực bơm', 'Rò rỉ bơm'],
        ['DEMO-TB03', 'Mạch an toàn', 'Dây chuyền B', 'Lỗi mạch an toàn'],
      ] as const;
      for (const [code, name, location, failureDescription] of assets) {
        const [asset] = await manager.query(
          `INSERT INTO assets(code, name, location)
           VALUES ($1, $2, $3)
           ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, location = EXCLUDED.location
           RETURNING id`,
          [code, name, location],
        );
        await manager.query(
          `INSERT INTO failure_modes(asset_id, description)
           SELECT $1::bigint, $2::varchar(250) WHERE NOT EXISTS
             (SELECT 1 FROM failure_modes WHERE asset_id = $1::bigint AND description = $2::varchar(250))`,
          [asset.id, failureDescription],
        );
      }
    });
    process.stdout.write(
      'Seed completed: roles, draft demo rule set, and three demo assets.\n',
    );
  } finally {
    await AppDataSource.destroy();
  }
}

seed().catch((error: unknown) => {
  process.stderr.write(
    `Seed failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
