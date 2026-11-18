# Định dạng nhập danh mục thiết bị

Nhập `.csv` mã UTF-8 hoặc `.xlsx`, tối đa 2 MB và 2.000 dòng dữ liệu. Dòng đầu tiên là tên cột. Tải tệp mẫu từ trang **Nhập Excel / CSV** của ứng dụng. Hệ thống đọc trang tính đầu tiên của Excel; ô chứa công thức không được chấp nhận, vì giá trị công thức có thể khác khi mở trên máy khác.

| Cột             | Bắt buộc | Quy tắc                                                                                                                               |
| --------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ma_thiet_bi`   | Có       | 2–30 ký tự chữ/số ASCII, dấu chấm, gạch dưới hoặc gạch ngang; không trùng trong tệp và database. Hệ thống chuẩn hóa thành chữ in hoa. |
| `ten_thiet_bi`  | Có       | 2–150 ký tự.                                                                                                                          |
| `vi_tri`        | Có       | 2–150 ký tự.                                                                                                                          |
| `ngay_van_hanh` | Không    | `YYYY-MM-DD`; không ghi nếu chưa xác nhận.                                                                                            |
| `gio_van_hanh`  | Không    | Số không âm, tối đa hai chữ số thập phân; mặc định 0.                                                                                 |
| `trang_thai`    | Không    | `ACTIVE`, `STOPPED`, `RETIRED`; mặc định `ACTIVE`.                                                                                    |
| `dang_hong`     | Không    | Một mô tả dạng hỏng tối đa 250 ký tự. Có thể bổ sung các dạng hỏng khác trên trang thiết bị.                                          |

Quy trình gồm hai bước: **Xem trước** kiểm tra toàn bộ tệp và lưu lỗi theo dòng; **Xác nhận nhập** chỉ khả dụng khi không có lỗi. Lúc xác nhận, hệ thống kiểm tra trùng mã lần nữa và lưu toàn bộ trong một transaction. Không có chế độ ghi đè thiết bị đang tồn tại.
