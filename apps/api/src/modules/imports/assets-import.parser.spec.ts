import ExcelJS from 'exceljs';
import { parseAssetImport } from './assets-import.parser';

describe('parseAssetImport', () => {
  it('parses a valid UTF-8 CSV asset row', async () => {
    const csv =
      'ma_thiet_bi,ten_thiet_bi,vi_tri,ngay_van_hanh,gio_van_hanh,trang_thai,dang_hong\nTB01,Động cơ,Xưởng A,2024-01-15,100.5,ACTIVE,Mòn ổ bi\n';
    const rows = await parseAssetImport('assets.csv', Buffer.from(csv));
    expect(rows).toHaveLength(1);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].data.code).toBe('TB01');
    expect(rows[0].data.operatingHours).toBe(100.5);
  });

  it('flags duplicate identifiers before database import', async () => {
    const csv =
      'ma_thiet_bi,ten_thiet_bi,vi_tri\nTB01,Động cơ,Xưởng A\ntb01,Bơm nước,Xưởng B\n';
    const rows = await parseAssetImport('assets.csv', Buffer.from(csv));
    expect(rows[1].errors).toContain('Mã thiết bị trùng trong tệp');
  });

  it('rejects impossible calendar dates and database-sized hour overflow', async () => {
    const csv =
      'ma_thiet_bi,ten_thiet_bi,vi_tri,ngay_van_hanh,gio_van_hanh\nTB03,Động cơ,Xưởng A,2025-02-30,1000000000000\n';
    const [row] = await parseAssetImport('assets.csv', Buffer.from(csv));
    expect(row.errors).toContain('Ngày vận hành phải ở dạng YYYY-MM-DD');
    expect(row.errors).toContain(
      'Giờ vận hành phải là số không âm, tối đa hai chữ số thập phân',
    );
  });

  it('parses an Excel worksheet and rejects formulas', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Assets');
    sheet.addRow(['ma_thiet_bi', 'ten_thiet_bi', 'vi_tri']);
    sheet.addRow(['TB02', 'Bơm', 'Xưởng B']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    expect((await parseAssetImport('assets.xlsx', buffer))[0].data.name).toBe(
      'Bơm',
    );
    sheet.getRow(2).getCell(2).value = { formula: 'A1', result: 'Bơm' };
    const formulaBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
    await expect(
      parseAssetImport('assets.xlsx', formulaBuffer),
    ).rejects.toThrow('công thức');
  });
});
