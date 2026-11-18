# Tiêu chí nghiệm thu theo báo cáo

- Số đo quá hạn hoặc thiếu: đánh giá chờ bổ sung, không công bố mức thấp.
- `L = 4`, `C = 4`: `R = 16`, mức cao.
- `L = 1`, `C` an toàn `= 5`: `R = 5` nhưng ưu tiên an toàn ngay.
- Thiếu vật tư hoặc lịch trùng: phương án không khả thi hoặc chuyển cấp, không sửa `R`.
- Trả lại hồ sơ: giữ bản đã gửi và lý do, tạo phiên bản chỉnh lý.
- Nghiệm thu không đạt: không đóng phiếu; tạo xử lý tiếp.
- Rủi ro tồn dư chưa chấp nhận: chưa đóng hoặc phải có chấp nhận đúng thẩm quyền và thời hạn.
- Báo cáo thiết bị: không đếm trùng nhiều dạng hỏng của một thiết bị.
- Báo cáo hiệu quả: thiếu mẫu quan sát phải thể hiện thiếu dữ liệu, không hiển thị `0` hoặc vô hạn.
- Sao lưu và phục hồi: đối chiếu được phiên bản hồ sơ, phê duyệt và nhật ký.

Phần 1 xác nhận schema, build và kết nối. Các trường hợp nghiệp vụ rủi ro trên được hiện thực và kiểm thử trong những phần tiếp theo.

## Nghiệm thu Phần 2

- Đăng nhập đúng tạo phiên; sai mật khẩu bị từ chối. Refresh xoay vòng, access token của phiên cũ hết hiệu lực; đăng xuất và đổi mật khẩu thu hồi phiên.
- Người dùng không có quyền tạo thiết bị bị từ chối; quản trị không thể tự khóa tài khoản hoặc xóa vai trò quản trị của chính mình.
- Tạo thiết bị, dạng hỏng, số đo và sự cố hợp lệ; bản ghi đầu vào sai bị từ chối trước khi ghi database.
- Nhập CSV/XLSX cho xem trước lỗi từng dòng; lô có lỗi không thể xác nhận; lô hợp lệ được ghi trọn vẹn và không được xác nhận lần hai.
- `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` và bài thử API trên PostgreSQL local đạt.

## Nghiệm thu Phần 3

- Bản DEMO không thể duyệt; bản nháp mới cần đủ bốn tiêu chí, mỗi tiêu chí năm mức và ít nhất một thông số đo bắt buộc. Bản đã duyệt không thể sửa.
- `L = 4`, `C an toàn = 2`, `C sản xuất = 4`, `C tài chính = 4` cho `C = 4`, `R = 16`, mức cao.
- `L = 1`, `C an toàn = 5` cho `R = 5`, mức nền vừa nhưng ưu tiên an toàn ngay; tạo cảnh báo khẩn trước khi xác nhận đánh giá.
- Thiếu hoặc quá hạn số đo tại mốc chốt giữ `WAITING_DATA` và không cho xác nhận; bổ sung dữ liệu sau đó yêu cầu phiên mới.
- Phiên đã xác nhận giữ điểm và nguồn; phiên sau thay thế phiên trước nhưng không xóa lịch sử. Một thiết bị có nhiều dạng hỏng chỉ xuất hiện một dòng ở bảng ưu tiên, có cờ thiếu đánh giá khi cần.
