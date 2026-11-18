import { basename } from 'node:path';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { writeAudit } from '../../common/audit';
import { parseAssetImport, ParsedRow } from './assets-import.parser';

@Injectable()
export class ImportsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async preview(file: Express.Multer.File | undefined, actorId: string) {
    if (!file) throw new BadRequestException('Chưa chọn tệp nhập');
    const rows = await parseAssetImport(file.originalname, file.buffer);
    const existing = (await this.db.query(
      'SELECT upper(code) AS code FROM assets WHERE upper(code) = ANY($1::text[])',
      [rows.map((row) => row.data.code)],
    )) as Array<{ code: string }>;
    const existingCodes = new Set(existing.map((item) => item.code));
    for (const row of rows)
      if (existingCodes.has(row.data.code))
        row.errors.push('Mã thiết bị đã có trong hệ thống');
    const errors = rows.filter((row) => row.errors.length).length;
    return this.db.transaction(async (manager) => {
      const [batch] = await manager.query(
        `INSERT INTO import_batches(import_type, filename, status, created_by)
         VALUES ('ASSETS', $1, $2, $3) RETURNING id::text AS id`,
        [
          basename(file.originalname).slice(0, 255),
          errors ? 'REJECTED' : 'READY',
          actorId,
        ],
      );
      for (const row of rows) {
        await manager.query(
          'INSERT INTO import_rows(batch_id, row_no, raw_data, validation_errors) VALUES ($1, $2, $3::jsonb, $4::jsonb)',
          [
            batch.id,
            row.rowNo,
            JSON.stringify(row.data),
            JSON.stringify(row.errors),
          ],
        );
      }
      await writeAudit(
        manager,
        actorId,
        'IMPORT_BATCH',
        batch.id,
        'PREVIEW',
        null,
        { rows: rows.length, invalidRows: errors },
      );
      return {
        id: batch.id,
        status: errors ? 'REJECTED' : 'READY',
        rowCount: rows.length,
        invalidRowCount: errors,
        rows: rows.slice(0, 100),
      };
    });
  }

  async detail(id: string, actorId: string) {
    const batches = await this.db.query(
      'SELECT id::text AS id, filename, status, created_by::text AS "createdBy", created_at AS "createdAt", imported_at AS "importedAt" FROM import_batches WHERE id = $1 AND import_type = $2',
      [id, 'ASSETS'],
    );
    if (!batches[0]) throw new NotFoundException('Không tìm thấy lần nhập');
    if (batches[0].createdBy !== actorId)
      throw new NotFoundException('Không tìm thấy lần nhập');
    const rows = await this.db.query(
      'SELECT row_no AS "rowNo", raw_data AS data, validation_errors AS errors FROM import_rows WHERE batch_id = $1 ORDER BY row_no LIMIT 100',
      [id],
    );
    const [count] = await this.db.query(
      'SELECT count(*)::int AS total, count(*) FILTER (WHERE jsonb_array_length(validation_errors) > 0)::int AS invalid FROM import_rows WHERE batch_id = $1',
      [id],
    );
    return {
      ...batches[0],
      rowCount: count.total,
      invalidRowCount: count.invalid,
      rows,
    };
  }

  async commit(id: string, actorId: string) {
    return this.db
      .transaction(async (manager) => {
        const batches = await manager.query(
          'SELECT id::text AS id, status, created_by::text AS "createdBy" FROM import_batches WHERE id = $1 AND import_type = $2 FOR UPDATE',
          [id, 'ASSETS'],
        );
        const batch = batches[0];
        if (!batch || batch.createdBy !== actorId)
          throw new NotFoundException('Không tìm thấy lần nhập');
        if (batch.status !== 'READY')
          throw new ConflictException(
            'Lần nhập chưa đạt kiểm tra hoặc đã được nhập',
          );
        const staged = (await manager.query(
          'SELECT row_no AS "rowNo", raw_data AS data, validation_errors AS errors FROM import_rows WHERE batch_id = $1 ORDER BY row_no',
          [id],
        )) as ParsedRow[];
        if (!staged.length || staged.some((row) => row.errors.length))
          throw new ConflictException('Dữ liệu nhập có lỗi');
        const codes = staged.map((row) => row.data.code);
        const existing = await manager.query(
          'SELECT code FROM assets WHERE upper(code) = ANY($1::text[])',
          [codes],
        );
        if (existing.length)
          throw new ConflictException(
            'Có mã thiết bị đã được tạo sau lúc xem trước; hãy tải tệp lên lại',
          );
        for (const row of staged) {
          const data = row.data;
          const [asset] = await manager.query(
            `INSERT INTO assets(code, name, location, operating_since, operating_hours, status)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
            [
              data.code,
              data.name,
              data.location,
              data.operatingSince,
              data.operatingHours,
              data.status,
            ],
          );
          if (data.failureMode)
            await manager.query(
              'INSERT INTO failure_modes(asset_id, description) VALUES ($1, $2)',
              [asset.id, data.failureMode],
            );
        }
        await manager.query(
          'UPDATE import_batches SET status = $1, imported_at = now() WHERE id = $2',
          ['IMPORTED', id],
        );
        await writeAudit(manager, actorId, 'IMPORT_BATCH', id, 'COMMIT', null, {
          importedAssets: staged.length,
        });
        return { id, importedAssets: staged.length, status: 'IMPORTED' };
      })
      .catch((error: unknown) => {
        if ((error as { code?: string }).code === '23505')
          throw new ConflictException(
            'Mã thiết bị đã tồn tại; hãy xem lại tệp nhập',
          );
        throw error;
      });
  }
}
