# API Phần 2 và 3

Base URL local: `http://127.0.0.1:3000/api/v1`. Tài liệu tương tác ở `http://127.0.0.1:3000/api/docs` khi chạy chế độ phát triển. Các endpoint dữ liệu yêu cầu `Authorization: Bearer <accessToken>`. Refresh token nằm trong cookie `HttpOnly`, không trả về cho JavaScript frontend.

| Phương thức và đường dẫn                                                    | Chức năng                                                         |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `POST /auth/login`                                                          | Đăng nhập; trả access token và thông tin người dùng.              |
| `POST /auth/refresh`, `POST /auth/logout`                                   | Làm mới hoặc kết thúc phiên.                                      |
| `GET /auth/me`, `POST /auth/change-password`                                | Thông tin tài khoản và đổi mật khẩu.                              |
| `GET /users`, `POST /users`, `PATCH /users/:id`                             | Quản lý tài khoản, chỉ quản trị viên.                             |
| `POST /users/:id/reset-password`                                            | Sinh mật khẩu mới, chỉ hiển thị một lần, thu hồi phiên cũ.        |
| `GET /assets`, `GET /assets/:id`, `POST /assets`, `PATCH /assets/:id`       | Danh sách, chi tiết, tạo và cập nhật thiết bị.                    |
| `POST /assets/:id/failure-modes`, `PATCH /assets/:id/failure-modes/:modeId` | Thêm và thay đổi dạng hỏng; vô hiệu hóa thay vì xóa.              |
| `GET /readings?assetId=...`, `POST /readings`                               | Xem và nhập số đo thủ công.                                       |
| `GET /incidents?assetId=...`, `POST /incidents`, `PATCH /incidents/:id`     | Xem, khai báo và cập nhật sự cố.                                  |
| `POST /imports/assets/preview`                                              | Tải `.xlsx`/`.csv` ở trường multipart `file`, nhận lỗi từng dòng. |
| `GET /imports/assets/:id`, `POST /imports/assets/:id/commit`                | Xem lại và xác nhận lần nhập hợp lệ.                              |

## Đánh giá rủi ro – Phần 3

| Phương thức và đường dẫn                                             | Chức năng                                                                    |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `GET /rule-sets`, `GET /rule-sets/:id`                               | Xem các phiên bản và bốn thang điểm.                                         |
| `POST /rule-sets`                                                    | Chuyên gia tạo bản nháp mới bằng cách sao chép thang điểm từ một bản có sẵn. |
| `PATCH /rule-sets/:id`, `PATCH /rule-sets/:id/criteria/:criterionId` | Chuyên gia sửa điều kiện số đo và thang điểm khi chưa duyệt.                 |
| `POST /rule-sets/:id/approve`                                        | Quản lý nhà máy phê duyệt và đặt thời điểm hiệu lực.                         |
| `GET /risk-assessments/overview`                                     | Một dòng mỗi thiết bị, dạng hỏng chi phối và cờ thiếu đánh giá.              |
| `GET /risk-assessments`, `GET /risk-assessments/:id`                 | Lịch sử và giải trình chi tiết.                                              |
| `POST /risk-assessments`, `POST /risk-assessments/:id/confirm`       | Chuyên gia lập và xác nhận phiên đánh giá.                                   |
| `GET /risk-alerts`, `POST /risk-alerts/:id/acknowledge`              | Xem cảnh báo khẩn; quản lý tiếp nhận.                                        |

Xem [quy trình và điều kiện dữ liệu](risk-workflow.md).

## Bảo trì và báo cáo – Phần 4

| Phương thức và đường dẫn                                                                          | Chức năng                                                              |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `GET/POST /maintenance/materials`, `POST /maintenance/stock-movements`                            | Danh mục vật tư và nhập/xuất kho.                                      |
| `GET/POST /maintenance/skills`, `POST /maintenance/user-skills`, `POST /maintenance/availability` | Kỹ năng và giờ sẵn sàng của kỹ thuật viên.                             |
| `GET/POST /maintenance/windows`, `POST /maintenance/windows/:id/approve`                          | Đề xuất và duyệt cửa sổ dừng máy.                                      |
| `GET/POST /maintenance/options`                                                                   | So sánh và tạo phương án từ đánh giá đã xác nhận.                      |
| `GET/POST /maintenance/requests`, `GET /maintenance/requests/:id`                                 | Danh sách, chi tiết và tạo phiếu nháp.                                 |
| `POST /maintenance/requests/:id/submit`, `POST /maintenance/requests/:id/decide`                  | Gửi phiên bản cố định và phê duyệt/trả lại/từ chối.                    |
| `GET /maintenance/work-orders`, `GET /maintenance/work-orders/:id`                                | Xem công việc.                                                         |
| `POST /maintenance/work-orders/:id/assign`, `.../start`, `.../complete`, `.../accept`             | Phân công, thực hiện và nghiệm thu.                                    |
| `GET /maintenance/reports/summary`, `GET /maintenance/reports/export.xlsx`                        | Báo cáo JSON và Excel.                                                 |
| `POST /risk-alerts/:id/close`                                                                     | Đóng cảnh báo sau khi có bằng chứng xử lý.                             |
| `POST /sensor-readings`                                                                           | Gateway gửi số đo bằng `x-sensor-key`; không dùng JWT của trình duyệt. |

Các endpoint ghi dữ liệu bảo trì yêu cầu vai trò chuyên môn tương ứng. Xem [quy trình Phần 4](maintenance-workflow.md), [ma trận quyền](permissions.md) và [hướng dẫn cảm biến](sensor-integration.md).

Cổng giám sát có thêm `GET/POST /sensor-monitoring/thresholds`, `POST /sensor-monitoring/thresholds/:id/deactivate`, `GET /sensor-monitoring/anomalies`, `POST /sensor-monitoring/anomalies/:id/confirm` và `POST /sensor-monitoring/anomalies/:id/dismiss`. Quyền cấu hình thuộc chuyên gia/trưởng bảo trì; quyền xác minh thuộc chuyên gia/kỹ thuật viên.
