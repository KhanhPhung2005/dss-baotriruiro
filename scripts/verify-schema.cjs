const assert = require('node:assert/strict');
const { PGlite } = require('@electric-sql/pglite');
process.env.TS_NODE_PROJECT = require('node:path').resolve(
  __dirname,
  '../apps/api/tsconfig.json',
);
require('ts-node/register/transpile-only');
const {
  InitialSchema1763424000000,
} = require('../apps/api/src/database/migrations/1763424000000-InitialSchema.ts');

async function main() {
  const db = new PGlite();
  const queryRunner = { query: (sql) => db.exec(sql) };
  const migration = new InitialSchema1763424000000();
  try {
    await migration.up(queryRunner);
    const result = await db.query(
      "SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
    );
    assert.equal(result.rows[0].count, 33);

    await db.query(
      "INSERT INTO assets(code, name, location) VALUES ('TEST-01','Động cơ thử','Xưởng A')",
    );
    await assert.rejects(
      db.query(
        "INSERT INTO assets(code, name, location) VALUES ('TEST-01','Trùng mã','Xưởng B')",
      ),
    );
    await db.query(
      "INSERT INTO failure_modes(asset_id, description) VALUES (1,'Mòn ổ bi')",
    );
    await db.query(
      "INSERT INTO rule_sets(version, horizon_days, classification_config) VALUES ('TEST-DRAFT',30,'{}')",
    );
    await assert.rejects(
      db.query(
        "INSERT INTO risk_assessments(failure_mode_id,rule_set_id,data_cutoff_at,l,c,r,status) VALUES (1,1,now(),4,4,15,'DRAFT')",
      ),
    );
    await assert.rejects(
      db.query(
        "INSERT INTO risk_assessments(failure_mode_id,rule_set_id,data_cutoff_at,status) VALUES (1,1,now(),'CONFIRMED')",
      ),
    );

    await migration.down(queryRunner);
    const after = await db.query(
      "SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
    );
    assert.equal(after.rows[0].count, 0);
    process.stdout.write(
      'Schema verified: 33 tables, uniqueness and risk constraints, rollback.\n',
    );
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  process.stderr.write(
    `Schema verification failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
