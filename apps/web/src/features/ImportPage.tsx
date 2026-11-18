import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthProvider';
import type { ImportPreview } from '../types';

export function ImportPage() {
  const { request } = useAuth();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setError('Chọn tệp .xlsx hoặc .csv');
      return;
    }
    const body = new FormData();
    body.append('file', file);
    setBusy(true);
    setError('');
    setMessage('');
    setPreview(null);
    try {
      setPreview(
        await request<ImportPreview>('/imports/assets/preview', {
          method: 'POST',
          body,
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không đọc được tệp');
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (!preview || preview.status !== 'READY') return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request<{ importedAssets: number }>(
        `/imports/assets/${preview.id}/commit`,
        { method: 'POST' },
      );
      setMessage(`Đã nhập ${result.importedAssets} thiết bị.`);
      setPreview({ ...preview, status: 'IMPORTED' });
      await queryClient.invalidateQueries({ queryKey: ['assets'] });
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Không nhập được dữ liệu',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">DỮ LIỆU NỀN</span>
          <h1>Nhập thiết bị từ Excel hoặc CSV</h1>
          <p>Xem trước và sửa toàn bộ lỗi trước khi lưu vào hệ thống.</p>
        </div>
      </div>
      <section className="panel narrow">
        <h2>Chọn tệp</h2>
        <p className="note">
          Tối đa 2 MB và 2.000 dòng. Các cột bắt buộc: <code>ma_thiet_bi</code>,{' '}
          <code>ten_thiet_bi</code>, <code>vi_tri</code>. Mã trùng sẽ bị từ
          chối.
        </p>
        <p>
          <a href="/assets-import-template.csv" download>
            Tải tệp CSV mẫu
          </a>
        </p>
        <form onSubmit={(event) => void upload(event)}>
          <input
            type="file"
            accept=".xlsx,.csv"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <div className="form-action">
            <button disabled={busy || !file}>
              {busy ? 'Đang xử lý…' : 'Xem trước dữ liệu'}
            </button>
          </div>
        </form>
      </section>
      {error && (
        <p className="alert error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="alert success" role="status">
          {message}
        </p>
      )}
      {preview && (
        <section className="panel">
          <div className="section-title">
            <div>
              <h2>Kết quả xem trước</h2>
              <p>
                {preview.rowCount} dòng · {preview.invalidRowCount} dòng lỗi ·{' '}
                {preview.status === 'READY'
                  ? 'Sẵn sàng nhập'
                  : preview.status === 'REJECTED'
                    ? 'Cần sửa tệp'
                    : 'Đã nhập'}
              </p>
            </div>
            {preview.status === 'READY' && (
              <button disabled={busy} onClick={() => void commit()}>
                Xác nhận nhập {preview.rowCount} thiết bị
              </button>
            )}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Dòng</th>
                  <th>Mã</th>
                  <th>Thiết bị</th>
                  <th>Vị trí</th>
                  <th>Trạng thái</th>
                  <th>Kiểm tra</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.rowNo}>
                    <td>{row.rowNo}</td>
                    <td>{row.data.code}</td>
                    <td>{row.data.name}</td>
                    <td>{row.data.location}</td>
                    <td>{row.data.status}</td>
                    <td>
                      {row.errors.length ? (
                        <span className="error-text">
                          {row.errors.join('; ')}
                        </span>
                      ) : (
                        <span className="success-text">Hợp lệ</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.rowCount > 100 && (
            <p className="note">
              Chỉ hiển thị 100 dòng đầu; hệ thống đã kiểm tra toàn bộ tệp.
            </p>
          )}
        </section>
      )}
    </>
  );
}
