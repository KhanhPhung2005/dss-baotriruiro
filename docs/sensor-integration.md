# Tích hợp gateway cảm biến

Đặt `SENSOR_INGEST_KEY` trong `apps/api/.env` bằng khóa ngẫu nhiên dài ít nhất 32 ký tự, không dùng cùng khóa JWT. Chạy `npm run db:migrate` và khởi động lại API. Gửi `POST /api/v1/sensor-readings` với `Content-Type: application/json` và `x-sensor-key: <khóa>`.

```json
{
  "eventId": "gateway-1:2026-11-18T08:00:00Z:TEMP:TB01",
  "assetCode": "DEMO-TB01",
  "parameter": "TEMP",
  "value": 42.5,
  "unit": "C",
  "measuredAt": "2026-11-18T08:00:00Z",
  "quality": "SUSPECT"
}
```

`eventId` phải ổn định khi gateway gửi lại cùng một lần đo; API trả `duplicate: true` thay vì ghi trùng. Nếu gateway đã kiểm định nguồn đo, có thể đặt `quality: "VALID"` và thêm `calibrationReference` (mã chứng nhận/phiên hiệu chuẩn). Chỉ số đo `VALID` mới được dùng để kiểm tra độ mới của đánh giá rủi ro. Gateway phải dùng HTTPS khi kết nối qua mạng, giữ khóa ở phía máy chủ và kiểm soát đồng hồ đo.

Trên trang **Số đo bất thường**, chuyên gia hoặc trưởng bảo trì cấu hình thông số, đơn vị, giới hạn dưới/trên, dạng hỏng liên quan và mức `HIGH` hoặc `URGENT` cho từng thiết bị. Khi gateway gửi giá trị ngoài ngưỡng, hệ thống tạo bản ghi bất thường. Nếu số đo `VALID` và mức `URGENT`, hệ thống tạo thêm cảnh báo trong ứng dụng. Kỹ thuật viên/chuyên gia phải kiểm tra thực tế rồi **xác nhận sự cố** hoặc **loại báo sai**, kèm lý do. Giá trị vượt ngưỡng chưa được coi là sự cố đã xác nhận. Cảnh báo báo sai được đóng với nhật ký; cảnh báo sự cố thật cần quy trình bảo trì và đánh giá lại để đóng.
