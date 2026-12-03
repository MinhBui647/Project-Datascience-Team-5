# EPL Clean Storage

Lớp lưu trữ **dữ liệu đã tích hợp và làm sạch** của dự án dự đoán kết quả Ngoại hạng Anh.

Hướng dẫn thao tác (kết nối, nạp, đọc): [docs/HANDOVER.md](docs/HANDOVER.md)

## 1. Vị trí trong luồng dữ liệu

```
raw_storage            Tích hợp & làm sạch          clean_storage                Người dùng
(schema raw)    ──►    (chạy trên máy       ──►     (schema clean         ──►    EDA, Link Analysis,
dữ liệu gốc            người phụ trách)             trên CockroachDB)            mô hình, trực quan hoá
                                          nạp                              đọc
```

`clean_storage` chỉ **lưu và phân phối**. Nó không làm sạch dữ liệu.

## 2. Chức năng

| Chức năng | Mô tả |
|---|---|
| Nạp dữ liệu dạng bảng | CSV, Parquet, JSON Lines; tên file và danh sách cột tuỳ người nạp |
| Lưu theo phiên bản | Mỗi lần nạp là một *build*, không ghi đè build cũ |
| Bỏ qua dữ liệu không đổi | Bộ dữ liệu giống bản mới nhất thì không lưu lại |
| Gỡ bản sai | Ẩn một build, người đọc tự thấy lại bản trước; bật lại được |
| Đọc dữ liệu | Hàm Python trả về DataFrame, xuất CSV, hoặc truy vấn SQL |
| Kiểm tra toàn vẹn | Khi đọc, dữ liệu được so với mã băm ghi lúc nạp |
| Truy vết | Ghi ai nạp, lúc nào, ghi chú, báo cáo QA, snapshot raw đã dùng |
| Phân quyền | Tài khoản nạp và tài khoản chỉ đọc riêng biệt |

## 3. Kiến trúc lưu trữ

**Nơi lưu:** CockroachDB Cloud, database `epl_raw_storage_v2`, schema `clean`.
Phần raw nằm ở schema `raw` cùng database; `clean_storage` không sửa gì trong đó.

```
clean.builds                          một dòng cho mỗi lần nạp
   │ build_id
   ▼
clean.datasets                        một dòng cho mỗi bộ dữ liệu trong lần nạp
   │ (build_id, dataset)
   ▼
clean.records                         một dòng cho mỗi dòng dữ liệu (JSONB)

view clean.latest_datasets            bản mới nhất còn công bố của TỪNG bộ dữ liệu
view clean.latest_records             các dòng dữ liệu của những bản đó
```

### `clean.builds`

| Cột | Ý nghĩa |
|---|---|
| `build_id` | Mã lần nạp, dạng `YYYYMMDDTHHMMSS_xxxxxx` (giờ UTC và 6 ký tự mã băm) |
| `published_at`, `published_by` | Thời điểm nạp, tài khoản nạp |
| `is_published` | `false` nghĩa là bản đã bị gỡ |
| `note` | Ghi chú của người nạp |
| `raw_snapshot_id` | Snapshot raw dùng làm đầu vào (người nạp khai báo, DB không đối chiếu) |
| `qa_report`, `source_manifest` | Nội dung file `qa_report.json`, `source_manifest.json` nếu có |

### `clean.datasets`

| Cột | Ý nghĩa |
|---|---|
| `build_id`, `dataset` | Khoá chính; `dataset` lấy từ tên file |
| `source_file` | Tên file đã nạp |
| `column_list` | Tên và kiểu suy đoán của từng cột, đúng thứ tự trong file |
| `key_columns` | Khoá không trùng, nếu người nạp khai báo |
| `row_count`, `content_sha256` | Số dòng và mã băm nội dung |

### `clean.records`

| Cột | Ý nghĩa |
|---|---|
| `build_id`, `dataset`, `row_no` | Khoá chính; `row_no` giữ thứ tự dòng |
| `data` | `{"tên cột": "giá trị dạng chữ"}`, ô trống là `null` |

### Cách tính "bản mới nhất"

Tính **riêng cho từng bộ dữ liệu**. Ví dụ:

| Lần nạp | Nội dung | `matches` mới nhất | `features` mới nhất |
|---|---|---|---|
| Build A | `matches`, `features` | A | A |
| Build B | chỉ `matches` | B | A |
| Gỡ build B | | A | A |

Những bộ dữ liệu phải khớp nhau thì nên nạp trong cùng một lần.

## 4. Phân quyền

| Tài khoản | Dành cho | Quyền trên schema `clean` |
|---|---|---|
| `raw_admin` | Quản trị viên | Toàn quyền |
| `epl_clean_writer` | Người tích hợp, làm sạch | Đọc, thêm build mới, gỡ và bật lại build |
| `epl_clean_reader` | Người dùng dữ liệu | Chỉ đọc |

Writer và reader không đọc được dữ liệu schema `raw`, nhưng vẫn thấy tên các bảng trong đó.
Writer không sửa, không xoá được dữ liệu đã nạp.

## 5. Kiểm tra khi nạp

| Điều kiện | Xử lý |
|---|---|
| Định dạng không hỗ trợ, dòng CSV thiếu trường, cột không tên hoặc trùng tên | Từ chối |
| `qa_report.json` cạnh file dữ liệu có mục lỗi | Từ chối |
| Khai báo `--key` mà khoá trống hoặc trùng | Từ chối |
| Không có `qa_report.json` | Cảnh báo |
| Thêm, bớt cột, đổi kiểu cột, số dòng giảm so với bản trước | Cảnh báo, vẫn nạp |

Mỗi lần nạp nằm trong một giao dịch: hoặc vào đủ, hoặc không có gì.

## 6. Lựa chọn thiết kế

| Lựa chọn | Lý do | Đánh đổi |
|---|---|---|
| Lưu dòng dạng JSONB thay vì bảng cột cố định | Đầu ra làm sạch còn thay đổi; không phải sửa bảng khi thêm cột hay file | Truy vấn SQL phải ép kiểu; tốn dung lượng; chặn lỗi dữ liệu yếu hơn |
| Không ghi đè, chỉ thêm phiên bản | Tái lập được kết quả, quay lại bản cũ được | Dung lượng tăng theo số lần nạp (một lần đủ `matches`, `features`, `cleaning_log` khoảng 27 MB, đo trên PostgreSQL local) |
| Mỗi lần nạp là bộ dữ liệu đầy đủ | Đơn giản, mỗi bản tự đứng được | Không nạp được riêng phần mới |

## 7. Giới hạn

- Chỉ nhận dữ liệu dạng bảng; không lưu ảnh, file mô hình, Excel.
- Các kiểm tra nằm trong script. Ai giữ tài khoản writer vẫn có thể `INSERT` thẳng bỏ qua kiểm tra.
- Quyền gỡ bản của writer là quyền `UPDATE` trên cả bảng `clean.builds`.
- Không tự đồng bộ giữa database local và cloud.
- Chưa có lịch nạp tự động.

## 8. Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `clean_storage/publish_clean.py` | Nạp, gỡ, bật lại; tạo bảng (`--init`) |
| `clean_storage/read_clean.py` | Đọc dữ liệu, xuất CSV, liệt kê build |
| `clean_storage/ingest_clean.py` | Phương án phụ: tải `clean/` từ Hugging Face rồi nạp (chưa chạy thử với kiến trúc hiện tại) |
| `sql/clean_schema_v3.sql` | Định nghĩa bảng và view |
| `sql/clean_roles.sql` | Tạo tài khoản, cấp quyền |
| `requirements.txt` | Thư viện Python |
| `docs/HANDOVER.md` | Hướng dẫn nạp và đọc |

## 9. Dựng lại từ đầu (quản trị viên)

1. Đặt `CLEAN_DATABASE_URL` bằng tài khoản admin.
2. `python clean_storage/publish_clean.py --init`
3. Sửa mật khẩu mẫu trong một bản sao `sql/clean_roles.local.sql`, rồi chạy bằng `psql`.
   Nếu tài khoản đã tồn tại thì đổi `CREATE USER` thành `ALTER USER`. Tạo user bằng SQL;
   user tạo trên CockroachDB Cloud Console mặc định có quyền `admin`.

Không đưa file `.env` hay mật khẩu admin lên git.
