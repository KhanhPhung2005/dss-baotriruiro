# Hệ thống hỗ trợ ra quyết định bảo trì thiết bị theo mức độ rủi ro

Đây là mã nguồn của đồ án DSS bảo trì cho một nhà máy. Phần 1 tạo nền tảng React, NestJS và PostgreSQL. Phần 2 bổ sung đăng nhập, phân quyền và dữ liệu nền. Phần 3 triển khai bộ quy tắc có phiên bản, chấm điểm rủi ro và cảnh báo an toàn. Phần 4 bổ sung phương án, vật tư, nguồn lực, phiếu duyệt, công việc, nghiệm thu và báo cáo. Cổng nhận số đo cảm biến có khóa riêng nhưng cần cấu hình gateway thực tế trước khi nhận dữ liệu từ phần cứng.

## Yêu cầu trên máy local

- Node.js 20.19 trở lên và npm.
- Docker Desktop với Docker Compose, hoặc một PostgreSQL tương thích.
- Cổng 5432, 3000 và 5173 chưa bị ứng dụng khác sử dụng.

Máy đang phát triển dự án có thể giữ tệp `.npmrc` riêng để đặt npm cache trên ổ D; tệp này không được đưa lên GitHub vì đường dẫn không dùng chung được. Docker Desktop có vùng lưu image và volume riêng; nếu muốn chuyển vùng đó sang D, dùng **Settings → Resources → Advanced → Disk image location** trong Docker Desktop trước khi chạy database.

## Chạy toàn bộ bằng Docker sau khi clone từ GitHub

Máy nhận dự án chỉ cần Git và Docker Desktop đang chạy. Từ thư mục gốc của bản clone, mở PowerShell và chạy:

```powershell
Copy-Item .env.example .env
```

Mở `.env`, thay `POSTGRES_PASSWORD` bằng mật khẩu **chỉ gồm chữ và số** để dùng an toàn trong URL kết nối, thay `JWT_SECRET` bằng một chuỗi ngẫu nhiên tối thiểu 32 ký tự. Không giữ giá trị `replace_with_...` và không commit `.env`.

```powershell
docker compose build
docker compose up -d db
docker compose run --rm api npm run db:migrate
docker compose run --rm api npm run db:seed
docker compose run --rm api npm run admin:create
docker compose up -d api web
```

Lệnh `admin:create` in tên đăng nhập và mật khẩu ngẫu nhiên; lưu riêng và đổi mật khẩu sau lần đăng nhập đầu. Mở `http://localhost:5173`. Kiểm tra `docker compose ps` nếu trang chưa lên; xem lỗi bằng `docker compose logs --tail=100 api web db`. Dừng bằng `docker compose down`; dữ liệu PostgreSQL nằm trong volume `postgres_data` và vẫn còn sau khi dừng. **Không chạy `docker compose down -v` nếu muốn giữ dữ liệu.**

Compose này đóng gói cả PostgreSQL, API NestJS và giao diện React/Nginx. `apps/api/.env` và `apps/web/.env` chỉ dùng cho cách chạy bằng npm bên dưới; Docker lấy cấu hình từ `.env` gốc. Docker chạy ở chế độ phát triển trên `localhost` để cookie đăng nhập hoạt động với HTTP local; nếu triển khai công khai cần thêm HTTPS và cấu hình production riêng. Mỗi máy clone có database riêng; dữ liệu đang có trên máy tác giả không tự đi theo GitHub.

## Đưa mã nguồn lên GitHub

Tạo một repository trống trên GitHub, không chọn tạo sẵn README hoặc `.gitignore`. Trong thư mục dự án, kiểm tra file chuẩn bị commit bằng `git status --short`; `.env`, `.npmrc`, `node_modules`, thư mục build và volume database không được xuất hiện. Sau đó chạy:

```powershell
git add .
git diff --cached --name-only
git commit -m "Initial risk maintenance DSS"
git remote add origin https://github.com/TEN_TAI_KHOAN/TEN_REPOSITORY.git
git push -u origin main
```

Thay URL bằng URL repository vừa tạo. Nếu Git báo `dubious ownership` trên máy tác giả do thư mục ổ D thuộc nhóm Administrators, chạy `git config --global --add safe.directory D:/IS402` rồi thực hiện lại lệnh Git. Người nhận chạy `git clone <URL_REPOSITORY>`, mở thư mục clone và làm theo mục Docker ở trên. Chọn repository **Private** và mời bạn vào phần Collaborators nếu chỉ muốn nhóm xem mã nguồn.

## Cài đặt lần đầu

1. Từ thư mục gốc, chạy `npm ci`.
2. Sao chép `.env.example` thành `.env` và thay `POSTGRES_PASSWORD` bằng mật khẩu local của bạn.
3. Sao chép `apps/api/.env.example` thành `apps/api/.env`. Sửa mật khẩu trong `DATABASE_URL` cho trùng với `.env` ở thư mục gốc. Đặt `JWT_SECRET` bằng chuỗi ngẫu nhiên dài ít nhất 32 ký tự; không dùng giá trị mẫu.
4. Sao chép `apps/web/.env.example` thành `apps/web/.env`.
5. Chạy `npm run db:up`, đợi PostgreSQL sẵn sàng, rồi chạy `npm run db:migrate` và `npm run db:seed`.
6. Chạy `npm run admin:create` một lần. Lệnh in tên đăng nhập và mật khẩu ngẫu nhiên; lưu mật khẩu ở nơi riêng tư, đăng nhập rồi đổi mật khẩu trong mục **Tài khoản**. Chạy lại lệnh sẽ không đổi mật khẩu admin hiện có.
7. Mở hai terminal ở thư mục gốc: chạy `npm run dev:api` trong terminal thứ nhất và `npm run dev:web` trong terminal thứ hai.
8. Mở `http://127.0.0.1:5173` hoặc `http://localhost:5173` và đăng nhập. Vite chuyển các yêu cầu `/api` đến API local nên cả hai địa chỉ dùng được. API health ở `http://127.0.0.1:3000/api/v1/health` phải trả về `status: ok`, `database: connected` và `schema: ready`.

Chỉ chạy một terminal `dev:web`. Nếu cổng 5173 đã được một Vite khác sử dụng, hãy dùng trang 5173 đang mở hoặc dừng Vite cũ rồi chạy lại. Vite được cấu hình không tự chuyển sang 5174 để tránh mở nhầm phiên frontend.

Trên PowerShell, có thể tạo tệp môi trường bằng `Copy-Item .env.example .env`, `Copy-Item apps/api/.env.example apps/api/.env`, và `Copy-Item apps/web/.env.example apps/web/.env`.

Nếu dùng PostgreSQL cài trực tiếp, bỏ bước `db:up`, tạo database tương ứng và sửa `DATABASE_URL`. Không đưa các tệp `.env` lên Git.

## Sử dụng Phần 2

- **Thiết bị:** xem, tìm kiếm, tạo, sửa thiết bị và quản lý các dạng hỏng; xóa thiết bị được thể hiện bằng trạng thái ngừng sử dụng để giữ lịch sử.
- **Số đo và sự cố:** mở chi tiết thiết bị để nhập số đo, ghi sự cố và xem lịch sử.
- **Nhập dữ liệu:** tải tệp mẫu tại giao diện hoặc xem [quy cách cột](docs/import-format.md), chọn CSV UTF-8 hoặc XLSX, kiểm tra lỗi từng dòng rồi xác nhận. Một tệp tối đa 2 MB và 2.000 dòng dữ liệu; cả lô chỉ được ghi khi tất cả dòng hợp lệ.
- **Quản trị tài khoản:** admin tạo tài khoản, gán vai trò, khóa/mở tài khoản và đặt lại mật khẩu. Xem [ma trận phân quyền](docs/permissions.md).
- Tài khoản `admin` ban đầu chỉ có vai trò quản trị hệ thống. Sau khi đăng nhập, tạo tài khoản chuyên môn với vai trò **Chuyên gia độ tin cậy** để quản lý thiết bị và nhập tệp; có thể gán thêm **Người vận hành** để ghi số đo và sự cố.
- **API:** xem [danh sách endpoint](docs/api.md). Khi chạy ở chế độ development, giao diện Swagger tại `http://127.0.0.1:3000/api/docs`.

Phiên truy cập được cấp trong thời gian ngắn; trình duyệt giữ refresh token bằng cookie HttpOnly. Sau khi đổi mật khẩu hoặc bị khóa tài khoản, phiên cũ bị thu hồi. Dữ liệu `DEMO-*` chỉ để thử nghiệm.

## Sử dụng Phần 3

**Muốn có dữ liệu để xem và trình bày ngay:** sau khi `db:migrate` và `db:seed`, chạy `npm run demo:populate` một lần. Lệnh tạo số đo, sự cố, bản quy tắc đã phê duyệt và ba đánh giá minh họa trên các thiết bị `DEMO-*`; chạy lại không tạo trùng. Lệnh cũng tạo hai tài khoản demo với mật khẩu ngẫu nhiên in ra một lần. Dữ liệu được gắn nhãn DEMO và không phản ánh tình trạng một nhà máy thực tế. Nếu chỉ cần xem, bạn có thể tiếp tục đăng nhập bằng tài khoản `admin` hiện có.

1. Quản trị tạo hai tài khoản: **Chuyên gia độ tin cậy** và **Quản lý nhà máy**. Người vận hành hoặc chuyên gia ghi số đo có thông số và thời điểm rõ ràng trên trang thiết bị.
2. Chuyên gia vào **Bộ quy tắc**, tạo phiên bản mới từ bản DEMO, rà soát thang điểm và đặt điều kiện số đo còn mới. Quản lý nhà máy phê duyệt phiên bản mới. Bản DEMO không được phê duyệt.
3. Mở dạng hỏng ở trang thiết bị hoặc trang **Đánh giá rủi ro**. Chuyên gia nhập bốn điểm, giải trình và nguồn; kiểm tra trạng thái dữ liệu rồi xác nhận nếu đủ. Xem [quy trình đánh giá chi tiết](docs/risk-workflow.md).
4. Mọi vai trò đăng nhập có thể xem ưu tiên và bằng chứng. Cảnh báo an toàn xuất hiện trên toàn ứng dụng; quản lý nhà máy hoặc trưởng bảo trì tiếp nhận trên trang rủi ro.

## Sử dụng Phần 4

Trang **Nguồn lực**: trưởng bảo trì tạo kỹ năng, gán cho kỹ thuật viên, ghi giờ sẵn sàng và đề xuất cửa sổ dừng máy; quản lý nhà máy duyệt cửa sổ. Trang **Bảo trì và báo cáo**: quản lý vật tư/tồn kho; chuyên gia lập phương án từ đánh giá đã xác nhận; trưởng bảo trì lập phiếu, chọn phương án và lịch; quản lý nhà máy duyệt/trả lại/từ chối; trưởng bảo trì phân công; kỹ thuật viên thực hiện; trưởng bảo trì nghiệm thu. Nghiệm thu đạt cần đánh giá rủi ro mới sau công việc. Nếu còn rủi ro cao hoặc cờ an toàn, cần chấp nhận rủi ro còn hiệu lực của quản lý nhà máy. Cảnh báo khẩn chỉ đóng sau khi có nghiệm thu đạt và đánh giá lại không còn cờ an toàn.

Màn hình báo cáo hiển thị số lượng, chi phí, giờ dừng, MTTR và cặp đánh giá trước/sau; tải CSV hoặc Excel và dùng **In / lưu PDF** trong trình duyệt. MTBF hiển thị thiếu dữ liệu cho đến khi có lịch sử giờ vận hành theo kỳ. Xem [quy trình Phần 4](docs/maintenance-workflow.md).

Cổng `POST /api/v1/sensor-readings` nhận số đo từ gateway bằng header `x-sensor-key`. Để bật, đặt `SENSOR_INGEST_KEY` ngẫu nhiên dài ít nhất 32 ký tự trong `apps/api/.env`, chạy `npm run db:migrate` và khởi động lại API. Không đưa khóa vào frontend. Số đo `VALID` phải có mã hiệu chuẩn; sự kiện trùng `eventId` không tạo bản ghi thứ hai. Trang **Số đo bất thường** cho chuyên gia/trưởng bảo trì đặt ngưỡng theo thiết bị; số đo vượt ngưỡng tạo bất thường cần xác minh, và ngưỡng khẩn từ số đo hợp lệ tạo cảnh báo trong ứng dụng. Kỹ thuật viên/chuyên gia xác nhận thành sự cố hoặc loại báo sai. Xem [hướng dẫn gateway](docs/sensor-integration.md).

Các bảng cảm biến và bất thường có migration riêng. Khi cập nhật mã trên máy đã có database, chạy `npm run db:migrate` hoặc `docker compose run --rm api npm run db:migrate` để áp dụng. Quy tắc demo và thiết bị demo không được coi là dữ liệu vận hành thật.

## Lệnh kiểm tra

| Lệnh                       | Công dụng                                                               |
| -------------------------- | ----------------------------------------------------------------------- |
| `npm run build`            | Biên dịch API và frontend                                               |
| `npm run typecheck`        | Kiểm tra kiểu TypeScript                                                |
| `npm run test`             | Chạy kiểm thử hiện có                                                   |
| `npm run lint`             | Kiểm tra quy tắc mã nguồn                                               |
| `npm run format:check`     | Kiểm tra định dạng tệp                                                  |
| `npm run db:migrate`       | Áp dụng migration chưa chạy                                             |
| `npm run db:seed`          | Thêm dữ liệu minh họa, chạy lặp được                                    |
| `npm run demo:populate`    | Nạp tình huống trình diễn đủ số đo, sự cố và đánh giá rủi ro            |
| `npm run admin:create`     | Tạo tài khoản quản trị ban đầu với mật khẩu ngẫu nhiên                  |
| `npm run db:verify-schema` | Chạy thử migration và ràng buộc bằng PostgreSQL nhúng, không cần Docker |
| `npm run db:down`          | Dừng container PostgreSQL, giữ volume dữ liệu                           |

Migration không tự chạy khi khởi động API; hãy chạy rõ lệnh `db:migrate` sau khi cập nhật mã. Các migration mới tạo bảng chống trùng sự kiện, ngưỡng đo và bất thường cảm biến. Seed chỉ tạo vai trò, một **bộ quy tắc nháp chưa được phê duyệt** và ba thiết bị mang mã `DEMO-*`. Những số liệu này không đại diện một nhà máy thực tế. Lệnh rollback migration sẽ xóa schema của migration tương ứng; chỉ dùng với database thử nghiệm đã sao lưu.

## Cấu trúc và an toàn dữ liệu

- `apps/api`: API NestJS và migration PostgreSQL.
- `apps/web`: giao diện React.
- `docs`: quy tắc nghiệp vụ, ERD và tiêu chí nghiệm thu.
- Ngày giờ lưu dưới dạng `timestamptz`/UTC; tiền bằng `numeric` theo VND.
- Không dùng `synchronize: true`: mọi thay đổi schema phải qua migration có kiểm soát.
- Seed không chứa tài khoản mặc định hoặc mật khẩu cứng. Tài khoản quản trị được tạo riêng bằng `admin:create`.

Tài liệu nghiệp vụ gốc: `Bao_cao_DSS_Bao_tri_rui_ro_chi_tiet.docx` do người dùng cung cấp. Những quy tắc cần phê duyệt thực tế được ghi riêng trong `docs/business-rules.md`.
