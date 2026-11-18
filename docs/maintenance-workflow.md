# Quy trình phương án và thực hiện bảo trì

## Luồng thao tác

1. **Chuyên gia độ tin cậy** tạo đánh giá rủi ro đã xác nhận, sau đó tạo một hoặc nhiều phương án cho phiên đánh giá. Phương án ghi chi phí thực hiện, chi phí dừng máy, giờ công, giờ dừng, rủi ro tồn dư dự kiến, vật tư và kỹ năng cần thiết. Nếu dùng xác suất trong chi phí kỳ vọng, cần nhập nguồn xác suất đã hiệu chuẩn; hệ thống không quy đổi điểm R thành xác suất.
2. **Trưởng bảo trì** quản lý tồn kho, kỹ năng và lịch sẵn sàng. Nếu phương án cần dừng máy, tạo cửa sổ dừng máy và yêu cầu **quản lý nhà máy** duyệt. Trưởng bảo trì tạo phiếu nháp, chọn phương án, ngân sách tối đa và khoảng thực hiện rồi gửi duyệt. API kiểm tra thiết bị, chi phí dự kiến, vật tư, kỹ năng/giờ sẵn sàng, cửa sổ dừng máy và xung đột với công việc đang mở.
3. **Quản lý nhà máy** duyệt, trả lại để chỉnh lý hoặc từ chối. Trả lại giữ phiên bản cũ và lý do; lần gửi tiếp theo tạo phiên bản mới. Phương án có rủi ro an toàn tồn dư cao cần hạn chấp nhận rủi ro. Khi duyệt, API kiểm tra lại tồn kho và giữ chỗ vật tư.
4. **Trưởng bảo trì** phân công kỹ thuật viên. Kỹ thuật viên được phân công bắt đầu, ghi kết quả và chi phí thực tế, sau đó gửi nghiệm thu. **Trưởng bảo trì** nghiệm thu; không đạt thì công việc quay về trạng thái làm lại. Đạt thì cần phiên đánh giá sau bảo trì đã xác nhận cho cùng thiết bị và cùng dạng hỏng. Trưởng bảo trì ghi lượng vật tư thực dùng và đơn giá; phần giữ chỗ chưa dùng được giải phóng. Chi phí vật tư thực dùng được cộng vào báo cáo.
5. Cảnh báo an toàn chỉ đóng nếu đã được tiếp nhận và có công việc nghiệm thu đạt cùng đánh giá lại không còn cờ an toàn. Bằng chứng đóng cảnh báo lưu trong nhật ký.

## Báo cáo

Báo cáo tổng hợp có số thiết bị, mức rủi ro, phiếu, công việc, chi phí, giờ dừng, sự cố và MTTR. Chỉ tính hiệu quả trước/sau khi có cặp đánh giá cùng dạng hỏng. Nếu thiếu mẫu, chỉ số để trống và ghi thiếu dữ liệu. MTBF chưa thể tính chính xác từ một giá trị giờ vận hành hiện tại; cần thêm lịch sử giờ vận hành theo kỳ. Tải CSV/XLSX hoặc in trang báo cáo ra PDF.

## Ranh giới triển khai

Những ngưỡng và vai trò duyệt là chính sách mẫu cho đồ án, cần nhà máy xác nhận trước khi vận hành thực tế. Tích hợp cảm biến cụ thể, email/SMS và hệ thống CMMS ngoài cần thông tin giao thức, tài khoản dịch vụ và quy tắc an toàn của đơn vị. Cổng gateway đã sẵn sàng nhưng không tự giao tiếp với phần cứng nếu chưa có bộ chuyển đổi tương ứng.
