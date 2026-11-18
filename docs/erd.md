# ERD và quy ước dữ liệu

Migration `1763424000000-InitialSchema.ts` là định nghĩa thực thi của schema. Các tên bảng dùng tiếng Anh để nhất quán với mã nguồn; chúng ánh xạ các bảng tiếng Việt trong báo cáo: `THIET_BI → assets`, `DANG_HONG → failure_modes`, `SO_DO → readings`, `SU_CO → incidents`, `BO_QUY_TAC → rule_sets`, `DANH_GIA_RUI_RO → risk_assessments`, `PHUONG_AN → maintenance_options`, `PHIEU_YEU_CAU → maintenance_requests`, `PHE_DUYET → approvals`, `LICH_SU_BAO_TRI → work_orders`, `VAT_TU → materials`, `CANH_BAO → alerts`, `NHAT_KY → audit_events`.

```text
assets 1 ── N failure_modes 1 ── N risk_assessments
assets 1 ── N readings
failure_modes 1 ── N incidents
rule_sets 1 ── N risk_criteria
rule_sets 1 ── N risk_assessments 1 ── N assessment_scores
risk_assessments 1 ── N maintenance_options
maintenance_requests 1 ── N request_versions 1 ── N approvals
request_versions 1 ── N work_orders 1 ── N acceptances
work_orders N ── N users qua assignments
work_orders N ── N materials qua material_usage
```

PostgreSQL lưu thời gian bằng `timestamptz` và số tiền VND bằng `numeric(18,2)`. FK mặc định ngăn xóa hồ sơ đang được tham chiếu. Các kiểm tra cùng thiết bị, cùng bộ quy tắc, thẩm quyền duyệt và xung đột lịch liên quan nhiều bảng sẽ được xử lý trong transaction của service ở phần nghiệp vụ, ngoài các `CHECK`, `UNIQUE` và FK đã có trong migration.
