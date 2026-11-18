# Quy tắc nghiệp vụ cần triển khai

Nguồn: báo cáo đồ án do người dùng cung cấp, các phần 1–5. Đây là chính sách **đề xuất trong đồ án**; đơn vị vận hành phải hiệu chỉnh và phê duyệt trước khi sử dụng thực tế.

1. Đơn vị đánh giá là một dạng hỏng của một thiết bị trong chân trời minh họa 30 ngày.
2. `L` và các chiều `C` nhận điểm 1–5. `C` bằng mức cao nhất của an toàn, sản xuất và tài chính. `R = L × C` từ 1–25. `R` là chỉ số ưu tiên, không phải xác suất.
3. Điểm thiết bị là `R` lớn nhất của các dạng hỏng còn hiệu lực. Khi hòa điểm, hiển thị dạng hỏng có hậu quả an toàn cao hơn nhưng vẫn giữ danh sách đầy đủ.
4. `R` từ 1–4: thấp; 5–9: vừa; 10–16: cao; 17–25: rất cao. `C` an toàn bằng 5 hoặc nguy hiểm tức thời kích hoạt luồng an toàn ngay, không thay đổi phép tính `R`.
5. Dữ liệu thiếu, không hợp lệ hoặc quá hạn không được mặc định là rủi ro thấp; phiên đánh giá ở trạng thái chờ bổ sung. Độ mới phải được cấu hình theo thông số và loại thiết bị.
6. Bộ quy tắc đã duyệt bất biến. Dữ liệu đến muộn hoặc thay đổi đánh giá đã xác nhận tạo phiên bản mới. Phải lưu thời điểm chốt, nguồn, người xác nhận và mức tin cậy.
7. So sánh phương án theo cùng kỳ; loại hoặc chuyển cấp phương án vi phạm điều kiện an toàn, rủi ro tồn dư, kỹ năng, vật tư, ngân sách hay cửa sổ dừng. Không chọn mặc định phương án rẻ nhất.
8. Chỉ dùng xác suất đã hiệu chuẩn trong tính chi phí sự cố kỳ vọng. Không quy đổi điểm `R` thành xác suất. Không tính trùng tổn thất dừng máy.
9. Phiếu duyệt gắn với phiên bản cố định. Trả lại và nghiệm thu không đạt giữ hồ sơ cũ, tạo bản chỉnh lý hoặc xử lý tiếp. Chỉ đóng phiếu khi đạt kỹ thuật và rủi ro tồn dư được chấp nhận đúng thẩm quyền.

Trước khi triển khai tại nhà máy, cần xác nhận thời hạn xử lý, quy trình an toàn, thang điểm hậu quả, định nghĩa dữ liệu đủ mới, cấp duyệt ngân sách và ngưỡng chấp nhận rủi ro tồn dư.
