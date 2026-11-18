import { BadRequestException } from '@nestjs/common';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';

const requiredHeaders = ['ma_thiet_bi', 'ten_thiet_bi', 'vi_tri'] as const;
const allowedHeaders = [
  ...requiredHeaders,
  'ngay_van_hanh',
  'gio_van_hanh',
  'trang_thai',
  'dang_hong',
] as const;
type Header = (typeof allowedHeaders)[number];

export interface AssetImportRow {
  code: string;
  name: string;
  location: string;
  operatingSince: string | null;
  operatingHours: number;
  status: 'ACTIVE' | 'STOPPED' | 'RETIRED';
  failureMode: string | null;
}

export interface ParsedRow {
  rowNo: number;
  data: AssetImportRow;
  errors: string[];
}

function textValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object')
    throw new BadRequestException(
      'Tệp có công thức hoặc kiểu ô không hỗ trợ; hãy dán giá trị trước khi nhập',
    );
  return String(value).trim();
}

function validCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function validateHeaders(cells: string[]): Map<Header, number> {
  const headers = cells.map((value) => value.trim().toLowerCase());
  const namedHeaders = headers.filter(Boolean);
  if (new Set(namedHeaders).size !== namedHeaders.length)
    throw new BadRequestException('Tên cột trong tệp bị trùng');
  for (const header of requiredHeaders)
    if (!headers.includes(header))
      throw new BadRequestException(`Thiếu cột bắt buộc: ${header}`);
  const unknown = headers.filter(
    (header) => header && !allowedHeaders.includes(header as Header),
  );
  if (unknown.length)
    throw new BadRequestException(
      `Cột không được hỗ trợ: ${unknown.join(', ')}`,
    );
  return new Map(headers.map((header, index) => [header as Header, index]));
}

function parseRows(matrix: string[][]): ParsedRow[] {
  if (matrix.length < 2)
    throw new BadRequestException('Tệp không có dòng dữ liệu');
  if (matrix.length > 2001)
    throw new BadRequestException('Tối đa 2.000 dòng dữ liệu mỗi lần nhập');
  const columns = validateHeaders(matrix[0]);
  const result: ParsedRow[] = [];
  const seen = new Set<string>();
  for (let index = 1; index < matrix.length; index++) {
    const values = matrix[index];
    if (values.every((value) => !value.trim())) continue;
    const get = (header: Header) =>
      values[columns.get(header) ?? -1]?.trim() ?? '';
    const code = get('ma_thiet_bi').toUpperCase();
    const name = get('ten_thiet_bi');
    const location = get('vi_tri');
    const date = get('ngay_van_hanh');
    const hoursText = get('gio_van_hanh');
    const statusText = get('trang_thai').toUpperCase() || 'ACTIVE';
    const failureMode = get('dang_hong');
    const errors: string[] = [];
    if (values.slice(matrix[0].length).some((value) => value.trim()))
      errors.push('Dòng có dữ liệu ngoài các cột đã khai báo');
    if (!/^[A-Z0-9._-]{2,30}$/.test(code))
      errors.push(
        'Mã thiết bị phải có 2–30 ký tự chữ, số, dấu chấm, gạch dưới hoặc gạch ngang',
      );
    if (seen.has(code)) errors.push('Mã thiết bị trùng trong tệp');
    seen.add(code);
    if (name.length < 2 || name.length > 150)
      errors.push('Tên thiết bị phải có 2–150 ký tự');
    if (location.length < 2 || location.length > 150)
      errors.push('Vị trí phải có 2–150 ký tự');
    if (date && !validCalendarDate(date))
      errors.push('Ngày vận hành phải ở dạng YYYY-MM-DD');
    const hours = hoursText ? Number(hoursText) : 0;
    if (
      !Number.isFinite(hours) ||
      hours < 0 ||
      hours > 999999999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(hoursText || '0')
    )
      errors.push(
        'Giờ vận hành phải là số không âm, tối đa hai chữ số thập phân',
      );
    if (!['ACTIVE', 'STOPPED', 'RETIRED'].includes(statusText))
      errors.push('Trạng thái phải là ACTIVE, STOPPED hoặc RETIRED');
    if (failureMode.length > 250) errors.push('Dạng hỏng không quá 250 ký tự');
    result.push({
      rowNo: index + 1,
      data: {
        code,
        name,
        location,
        operatingSince: date || null,
        operatingHours: Number.isFinite(hours) ? hours : 0,
        status: ['ACTIVE', 'STOPPED', 'RETIRED'].includes(statusText)
          ? (statusText as AssetImportRow['status'])
          : 'ACTIVE',
        failureMode: failureMode || null,
      },
      errors,
    });
  }
  if (!result.length)
    throw new BadRequestException('Tệp không có dòng dữ liệu');
  return result;
}

export async function parseAssetImport(
  filename: string,
  buffer: Buffer,
): Promise<ParsedRow[]> {
  const extension = filename.toLowerCase().split('.').pop();
  if (extension === 'csv') {
    let content: string;
    try {
      content = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
      throw new BadRequestException('CSV phải dùng mã UTF-8');
    }
    try {
      return parseRows(
        parseCsv(content, { bom: true, skip_empty_lines: true }) as string[][],
      );
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException(
        'Không đọc được CSV; kiểm tra dấu phẩy và dấu ngoặc kép',
      );
    }
  }
  if (extension === 'xlsx') {
    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(Uint8Array.from(buffer).buffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new BadRequestException('Excel không có trang dữ liệu');
      if (sheet.rowCount > 2001)
        throw new BadRequestException('Tối đa 2.000 dòng dữ liệu mỗi lần nhập');
      const matrix: string[][] = [];
      sheet.eachRow({ includeEmpty: true }, (row) => {
        const values: string[] = [];
        row.eachCell({ includeEmpty: false }, (cell, column) => {
          if (column > 7 && textValue(cell.value))
            throw new BadRequestException(
              'Excel có dữ liệu ngoài bảy cột được hỗ trợ',
            );
        });
        for (let column = 1; column <= 7; column++)
          values.push(textValue(row.getCell(column).value));
        matrix.push(values);
      });
      return parseRows(matrix);
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Không đọc được tệp Excel .xlsx');
    }
  }
  throw new BadRequestException('Chỉ hỗ trợ tệp .xlsx hoặc .csv');
}
