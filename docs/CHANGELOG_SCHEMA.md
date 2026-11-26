# Lịch sử thay đổi schema dữ liệu (TV2)

Quy tắc: thêm / bớt / đổi tên / đổi định nghĩa cột trong `matches.csv` hoặc `features.csv`
→ tăng `schema_version` trong `config/data_contract.json` → ghi một mục ở đây → báo TV4 chạy lại EDA readiness.

`contract.py` (giai đoạn 7 của `run_prepare.py`) tự chặn: nếu danh sách cột đổi mà `schema_version` chưa tăng,
pipeline dừng với exit code 1 và giữ nguyên `feature_spec.csv` cũ.

| schema_version | Ngày | Thay đổi | Lý do / yêu cầu | Ảnh hưởng |
|---|---|---|---|---|
| 1 | 2026-11-26 | Mốc đầu tiên: matches.csv 106 cột, features.csv 113 cột (98 đặc trưng). Công bố `feature_spec.csv`, `source_freshness.json`, khối `outputs` trong `source_manifest.json`, cột `action` trong `cleaning_log.csv`, `config/data_contract.json` | DR-001; thiết kế EDA Data Readiness | Không đổi giá trị dữ liệu (kiểm tra: matches.csv, cleaned.csv trùng từng byte với bản trước; features.csv lệch ≤ 2,2e-16) |
