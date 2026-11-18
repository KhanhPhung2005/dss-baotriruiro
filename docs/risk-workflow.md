# Quy trình đánh giá rủi ro – Phần 3

Phạm vi này dựa trên báo cáo đồ án do nhóm cung cấp và quy tắc tại [business-rules.md](business-rules.md). Các thang điểm, giới hạn giờ và mức ưu tiên là **chính sách đề xuất của đồ án**. Nhà máy cần kiểm tra, hiệu chỉnh và phê duyệt trước khi dùng trong vận hành thực tế.

## 1. Chuẩn bị bộ quy tắc

1. Quản trị hệ thống tạo tài khoản **Chuyên gia độ tin cậy** và **Quản lý nhà máy**.
2. Chuyên gia mở **Bộ quy tắc**, sao chép bốn thang điểm từ `DEMO-DRAFT-1` sang một phiên bản mới. Bản DEMO không thể được phê duyệt trực tiếp.
3. Chuyên gia kiểm tra và sửa mô tả năm mức của L, C an toàn, C sản xuất và C tài chính. Cấu hình ít nhất một thông số đo bắt buộc và số giờ còn mới, ví dụ `TEMP:24`. Bản hiện tại áp dụng danh sách thông số này cho toàn bộ thiết bị của nhà máy thí điểm; phân loại theo loại thiết bị cần mở rộng hồ sơ thiết bị ở giai đoạn sau.
4. Quản lý nhà máy duyệt phiên bản. Chỉ phiên bản đã duyệt và đến thời điểm hiệu lực được dùng để đánh giá. Sau duyệt, API khóa mọi thay đổi tới cấu hình và thang điểm; muốn thay đổi phải tạo phiên bản mới.

## 2. Chốt dữ liệu và chấm điểm

- Mỗi phiên gắn **một dạng hỏng**, một bộ quy tắc và một thời điểm chốt. Chuyên gia nhập L cùng ba chiều C trong thang 1–5, giải trình và độ tin cậy từng điểm, kèm nguồn bằng chứng. Số đo bắt buộc còn mới được tự gắn ID nguồn; nguồn thủ công và sự cố cũng có thể được ghi nhận.
- Dữ liệu đo chỉ được tính nếu `quality = VALID`, thời điểm đo và thời điểm ghi nhận đều không sau mốc chốt. Thiếu hoặc quá hạn ở mốc chốt khiến phiên ở trạng thái `WAITING_DATA`; bổ sung dữ liệu sau đó phải tạo phiên mới.
- Hệ thống tính `C = max(C an toàn, C sản xuất, C tài chính)` và `R = L × C`. Mức nền: 1–4 thấp, 5–9 vừa, 10–16 cao, 17–25 rất cao. **R không phải xác suất hỏng.** Điểm nháp chỉ hiển thị tạm tính; `R` được lưu thành kết quả công bố khi chuyên gia xác nhận.
- Nếu C an toàn bằng 5 hoặc chuyên gia đánh dấu nguy hiểm tức thời và ghi lý do, phiên chuyển `EMERGENCY_ESCALATED` ngay, tạo cảnh báo khẩn trong ứng dụng. Người dùng phải thực hiện quy trình an toàn và thông báo người phụ trách của đơn vị. Người quản lý tiếp nhận cảnh báo; thao tác tiếp nhận không có nghĩa nguy cơ đã được khắc phục. Chưa có gửi SMS/email tự động.
- Phiên đủ dữ liệu được xác nhận thành `CONFIRMED`. Bản đã xác nhận trước của cùng dạng hỏng chuyển `SUPERSEDED`, vẫn giữ điểm, nguồn, mốc dữ liệu và nhật ký để truy vết. Phiên mới không được xác nhận với mốc chốt cũ hơn phiên hiện hành.

## 3. Xem ưu tiên

Trang **Đánh giá rủi ro** hiển thị từng dạng hỏng và một dòng cho mỗi thiết bị. Dạng hỏng chi phối có R cao nhất; nếu hòa R, ưu tiên dạng hỏng có điểm C an toàn cao hơn. Cờ an toàn được xếp trước nhưng không thay đổi R. Thiết bị còn dạng hỏng chưa có đánh giá xác nhận được ghi **thiếu đánh giá**, không gán mức thấp. Người xem có thể mở điểm, giải trình, độ tin cậy, thời điểm chốt, phiên bản quy tắc và nguồn dữ liệu.

Phần 3 chưa lập phương án, cân đối vật tư/lịch, duyệt phiếu hoặc đóng cảnh báo sau xử lý; đó là các bước tiếp theo của vòng quyết định.

## Dữ liệu trình diễn

Lệnh `npm run demo:populate` tạo tình huống giả định, chạy lặp được: `DEMO-TB01` có `R = 16` mức cao; `DEMO-TB02` có `R = 6` mức vừa; `DEMO-TB03` có `R = 5` mức vừa nhưng cờ ưu tiên an toàn ngay. Lệnh tạo số đo `TEMP` còn mới tại thời điểm chốt, hai sự cố mẫu, một bản quy tắc `DEMO-PILOT-1` cùng người soạn/người duyệt demo, ba đánh giá đã xác nhận và một cảnh báo an toàn. Dữ liệu chỉ dùng để thử giao diện và trình bày đồ án. Không dùng kết quả này để quyết định bảo trì thực tế.
