# Ma trận quyền Phần 2 và 3

| Vai trò               | Xem thiết bị, số đo, sự cố | Sửa thiết bị và dạng hỏng | Ghi số đo, khai báo sự cố | Cập nhật sự cố | Nhập Excel/CSV | Quản lý tài khoản |
| --------------------- | -------------------------- | ------------------------- | ------------------------- | -------------- | -------------- | ----------------- |
| Vận hành              | Có                         | Không                     | Có                        | Không          | Không          | Không             |
| Kỹ thuật viên         | Có                         | Không                     | Có                        | Có             | Không          | Không             |
| Chuyên gia độ tin cậy | Có                         | Có                        | Có                        | Có             | Có             | Không             |
| Trưởng bảo trì        | Có                         | Có                        | Không                     | Có             | Có             | Không             |
| Quản lý nhà máy       | Có                         | Không                     | Không                     | Không          | Không          | Không             |
| Quản trị hệ thống     | Có                         | Không                     | Không                     | Không          | Không          | Có                |

API kiểm tra quyền ở mỗi request. Giao diện chỉ ẩn thao tác để dễ dùng, không thay thế kiểm tra ở API. Quản trị tài khoản không có quyền duyệt hay sửa đánh giá chuyên môn chỉ vì là quản trị viên. Thay vai trò, khóa tài khoản hoặc đổi mật khẩu sẽ thu hồi các phiên đăng nhập đang hoạt động.

| Vai trò                                    | Xem quy tắc, đánh giá, cảnh báo | Soạn quy tắc, chấm và xác nhận | Duyệt quy tắc | Tiếp nhận cảnh báo |
| ------------------------------------------ | ------------------------------- | ------------------------------ | ------------- | ------------------ |
| Vận hành, kỹ thuật viên, quản trị hệ thống | Có                              | Không                          | Không         | Không              |
| Chuyên gia độ tin cậy                      | Có                              | Có                             | Không         | Không              |
| Trưởng bảo trì                             | Có                              | Không                          | Không         | Có                 |
| Quản lý nhà máy                            | Có                              | Không                          | Có            | Có                 |

## Quyền Phần 4

| Vai trò                      | Quyền ghi dữ liệu                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- |
| Chuyên gia độ tin cậy        | Tạo phương án từ đánh giá đã xác nhận.                                                                   |
| Trưởng bảo trì               | Quản lý vật tư, kỹ năng, lịch sẵn sàng; đề xuất cửa sổ dừng máy; tạo/gửi phiếu; phân công và nghiệm thu. |
| Quản lý nhà máy              | Duyệt cửa sổ dừng máy; duyệt, trả lại hoặc từ chối phiếu.                                                |
| Kỹ thuật viên được phân công | Bắt đầu và hoàn thành công việc được giao.                                                               |
| Mọi vai trò đã đăng nhập     | Xem nguồn lực, phương án, phiếu, công việc và báo cáo.                                                   |

Cổng số đo cảm biến dùng khóa riêng ở gateway. Vai trò `SYSTEM_ADMIN` không mặc nhiên có quyền duyệt phương án hoặc nghiệm thu. API kiểm tra quyền tại từng endpoint.

Chuyên gia độ tin cậy hoặc trưởng bảo trì cấu hình ngưỡng đo. Kỹ thuật viên hoặc chuyên gia độ tin cậy xác nhận/loại bất thường cảm biến. Số đo từ gateway chỉ được coi là nguồn hợp lệ khi có mã hiệu chuẩn.
