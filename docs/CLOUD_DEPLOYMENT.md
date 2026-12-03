# Raw Storage trên Cloud (CockroachDB) — Hướng dẫn truy cập và vận hành

Tài liệu này mô tả bản sao **chỉ đọc** của PostgreSQL `epl_raw_storage_v2` được đặt trên CockroachDB Cloud để cả nhóm truy cập dữ liệu raw mà không phụ thuộc máy của Team Member #3. Nó thay thế cách truy cập qua Tailscale trong [raw_data_handover.md](raw_data_handover.md) (mục *PostgreSQL Remote Connection*).

- Phần **1–3**: dành cho thành viên nhóm (kết nối, đọc dữ liệu).
- Phần **4–7**: dành cho người vận hành (Team Member #3): dựng cluster, đồng bộ, tắt cluster, xử lý lỗi.

> **Hạn dùng:** cluster chạy bằng gói dùng thử (credit 400 USD, hết hạn **01/01/2027**) và sẽ bị xóa sau buổi trình bày. Sau thời điểm đó mọi kết nối bên dưới sẽ thất bại. Dữ liệu gốc vẫn còn trong PostgreSQL local và Hugging Face.

---

## 1. Kiến trúc

```text
Crawler ──► Hugging Face ──► Ingest tự động (máy Team Member #3, 19:00 mỗi ngày)
                                        │
                                        ▼
                         PostgreSQL local  +  archive file gốc (raw-archive-v2)
                                        │  đồng bộ một chiều (task "Cloud Sync", 19:10, mỗi 30 phút)
                                        ▼
                         CockroachDB Cloud (chỉ đọc cho cả nhóm)
                                        │
                                        ▼
                     Cleaning / Integration / các thành viên khác
```

- **Hugging Face vẫn là nơi bàn giao dữ liệu crawl.** Người phụ trách crawl không cần đổi gì.
- **Ingest vẫn ghi vào PostgreSQL local.** Cloud chỉ là bản sao để chia sẻ; archive file gốc (nguồn chuẩn để tái lập) vẫn nằm trên máy local.
- Cloud luôn **chậm hơn local tối đa vài chục phút** (đến lần đồng bộ gần nhất), và chỉ cập nhật khi máy Team Member #3 bật.

## 2. Thông tin kết nối (dành cho thành viên nhóm)

| Tham số | Giá trị |
|---|---|
| Dịch vụ | CockroachDB Cloud (Standard, AWS Singapore, phiên bản v26.2) |
| Host | `lucid-roc-37268.j77.aws-ap-southeast-1.cockroachlabs.cloud` |
| Port | `26257` (không phải 5432) |
| Database | `epl_raw_storage_v2` |
| Schema | `raw` |
| User | `epl_cleaner` |
| Mật khẩu | `yWoC0hFzMc2M9UfCtz3p2w` |
| Quyền | Chỉ đọc (`SELECT`); không `INSERT/UPDATE/DELETE/DROP/CREATE` |
| Mã hóa | Bắt buộc TLS, `sslmode=verify-full` |

> Đây là tài khoản chỉ đọc cho dữ liệu bóng đá phục vụ bài tập lớn. Repo nhóm là public nên **mật khẩu này ai cũng đọc được**; cluster sẽ bị xóa sau buổi trình bày. Không dùng lại mật khẩu này ở bất kỳ nơi nào khác.

**Dữ liệu hiện có (03/12/2026):** 8.511.290 bản ghi trong `raw.raw_records`, 38 snapshot đã hoàn tất, snapshot mới nhất là **401**. Dung lượng khoảng 6,1 GB.

Lấy snapshot hoàn tất mới nhất bất cứ lúc nào:

```sql
SELECT max(snapshot_id) FROM raw.snapshot_runs WHERE status = 'completed';
```

## 3. Hướng dẫn kết nối từng bước

### 3.1. Chuẩn bị môi trường Python (như hướng dẫn cũ)

```powershell
git clone <repo của nhóm>
cd EPL_Raw_Storage
py -3.11 -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### 3.2. Tải chứng chỉ CA (chỉ làm một lần mỗi máy)

CockroachDB Cloud mã hóa kết nối; máy bạn cần chứng chỉ gốc để xác minh máy chủ.

**Windows (PowerShell):**

```powershell
mkdir -p $env:appdata\postgresql\; Invoke-WebRequest -Uri https://cockroachlabs.cloud/clusters/d9799d14-25dc-4301-9f1f-4829f1833d4b/cert -OutFile $env:appdata\postgresql\root.crt
```

**macOS / Linux:**

```bash
curl --create-dirs -o $HOME/.postgresql/root.crt 'https://cockroachlabs.cloud/clusters/d9799d14-25dc-4301-9f1f-4829f1833d4b/cert'
```

File đặt đúng ở `%APPDATA%\postgresql\root.crt` (Windows) hoặc `~/.postgresql/root.crt` (macOS/Linux) là **vị trí mặc định** mà thư viện kết nối tự tìm, nên không cần chỉ đường dẫn trong code. Chứng chỉ này là chứng chỉ công khai, không phải bí mật.

### 3.3. Cấu hình `.env`

Tạo `.env` từ `.env.example` rồi sửa:

```dotenv
DB_HOST=lucid-roc-37268.j77.aws-ap-southeast-1.cockroachlabs.cloud
DB_PORT=26257
DB_NAME=epl_raw_storage_v2
DB_USER=epl_cleaner
DB_PASSWORD=yWoC0hFzMc2M9UfCtz3p2w
```

`.env.v2` giữ `DB_NAME=epl_raw_storage_v2`. Hai file này nằm trong `.gitignore`, **không commit**.

### 3.4. Bật TLS đầy đủ cho phiên làm việc

Code của repo không tự đặt `sslmode`, nên đặt biến môi trường trước khi chạy (mỗi cửa sổ terminal):

```powershell
$env:PGSSLMODE = "verify-full"        # Windows PowerShell
```

```bash
export PGSSLMODE=verify-full           # macOS / Linux
```

### 3.5. Kiểm tra truy xuất

```powershell
# 5 file đầu của snapshot mới nhất (thay 401 bằng snapshot mới nhất ở mục 2)
python -B -m scripts.access.raw_data_access --list-files --snapshot-id 401 --limit 5

# 2 bản ghi của một file lấy từ kết quả trên (gõ đường dẫn trực tiếp)
python -B -m scripts.access.raw_data_access --records --snapshot-id 401 --path "2026_2027_new/football_data_raw_2627.csv" --limit 2
```

Kết quả đúng có `"state": "VERIFIED_READONLY"`. Cách phân trang bằng con trỏ `next_after_path` / `next_after_record_id` giữ nguyên như [raw_data_handover.md](raw_data_handover.md).

Đọc trực tiếp bằng Python (không qua CLI):

```python
import os, psycopg

conn = psycopg.connect(
    host="lucid-roc-37268.j77.aws-ap-southeast-1.cockroachlabs.cloud",
    port=26257, dbname="epl_raw_storage_v2",
    user="epl_cleaner", password=os.environ["EPL_CLOUD_PASSWORD"],
    sslmode="verify-full",          # dùng chứng chỉ ở vị trí mặc định (mục 3.2)
)
with conn.cursor() as cur:
    cur.execute("SELECT record_id, raw_data FROM raw.raw_records WHERE file_id = %s "
                "AND record_id > %s ORDER BY record_id LIMIT 100", (462, 0))
    rows = cur.fetchall()
```

### 3.6. Quy tắc sử dụng

- Chỉ đọc. Mọi lệnh ghi đều bị từ chối.
- **Luôn lọc theo `file_id` hoặc `snapshot_id` và phân trang** (`LIMIT`). Không quét toàn bộ `raw.raw_records` (8,5 triệu dòng) và không chạy `SELECT count(*)` lặp lại: cluster chỉ có 2 vCPU dùng chung cho cả nhóm và cho buổi demo.
- Ghi `snapshot_id` và `file_id` đã xử lý để làm incremental cleaning.

---

## 4. Dựng cluster và nạp dữ liệu (người vận hành)

Đã thực hiện ngày 02–03/12/2026. Ghi lại để có thể dựng lại.

| Bước | Việc làm | Ghi chú |
|---|---|---|
| 1 | Tạo cluster **Standard**, AWS, **Singapore (ap-southeast-1)**, 2 vCPU | Khoảng 0,21 USD/giờ, tính vào credit 400 USD. Chỉ tạo **một** cluster |
| 2 | Tạo SQL user `raw_admin` trên console | Lưu mật khẩu riêng (trình quản lý mật khẩu) |
| 3 | Tải chứng chỉ CA (mục 3.2) và tạo database | `python scripts/cloud/cloud_sql.py --db defaultdb -c "CREATE DATABASE IF NOT EXISTS epl_raw_storage_v2"` |
| 4 | Áp dụng schema gốc, rồi đổi cột ID sang `BY DEFAULT` | Xem lệnh bên dưới |
| 5 | Nạp dữ liệu ban đầu | `python scripts/cloud/migrate_to_cloud.py --target-env-file .env.cloud` (khoảng 70 phút ở tốc độ ~3.000 dòng/giây) |
| 6 | Tạo `epl_sync` (đồng bộ) và `epl_cleaner` (nhóm) trên console, **gỡ `admin`**, cấp quyền | Xem mục 4.1 |
| 7 | Tạo `.env.cloud` và cài lịch đồng bộ | Xem mục 5 |

**Bước 4 — schema và cột ID:**

```powershell
python scripts/cloud/cloud_sql.py --db epl_raw_storage_v2 -f sql/schema/raw_schema_v2.sql
python scripts/cloud/cloud_sql.py --db epl_raw_storage_v2 `
  -c "ALTER TABLE raw.raw_sources ALTER COLUMN source_id SET GENERATED BY DEFAULT" `
  -c "ALTER TABLE raw.snapshot_runs ALTER COLUMN snapshot_id SET GENERATED BY DEFAULT" `
  -c "ALTER TABLE raw.raw_files ALTER COLUMN file_id SET GENERATED BY DEFAULT" `
  -c "ALTER TABLE raw.file_observations ALTER COLUMN observation_id SET GENERATED BY DEFAULT" `
  -c "ALTER TABLE raw.archive_members ALTER COLUMN member_id SET GENERATED BY DEFAULT" `
  -c "ALTER TABLE raw.raw_records ALTER COLUMN record_id SET GENERATED BY DEFAULT" `
  -c "ALTER TABLE raw.ingestion_logs ALTER COLUMN log_id SET GENERATED BY DEFAULT"
```

`schema/raw_schema_v2.sql` chạy nguyên vẹn trên CockroachDB, **không cần sửa file**. Cột ID phải là `BY DEFAULT` vì nạp và đồng bộ ghi ID tường minh; cụm v26.2 từ chối ghi ID vào cột `GENERATED ALWAYS`. Giữ `BY DEFAULT` vĩnh viễn trên cloud (đây là bản sao chỉ đọc nên không ảnh hưởng người dùng).

`cloud_sql.py` hỏi mật khẩu ở dòng nhập ẩn (hoặc đọc biến `PGPASSWORD`); có thể dán từ clipboard bằng `$env:PGPASSWORD = (Get-Clipboard | Out-String).Trim()` rồi `Remove-Item Env:PGPASSWORD` khi xong.

### 4.1. Phân quyền — chú ý quan trọng

> **Console tự gán vai trò `admin` cho mọi user tạo qua giao diện.** Nếu không gỡ, user "chỉ đọc" vẫn xóa và sửa được dữ liệu. Sau khi tạo user trên console **phải** gỡ `admin` và cấp quyền cụ thể.

```sql
-- Đồng bộ (epl_sync): đọc/ghi 7 bảng, chỉ xóa được trên raw_records, không tạo được bảng
REVOKE admin FROM epl_sync;
GRANT CONNECT ON DATABASE epl_raw_storage_v2 TO epl_sync;
GRANT USAGE ON SCHEMA raw TO epl_sync;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA raw TO epl_sync;
GRANT DELETE ON TABLE raw.raw_records TO epl_sync;

-- Nhóm (epl_cleaner): chỉ đọc
REVOKE admin FROM epl_cleaner;
GRANT CONNECT ON DATABASE epl_raw_storage_v2 TO epl_cleaner;
GRANT USAGE ON SCHEMA raw TO epl_cleaner;
GRANT SELECT ON ALL TABLES IN SCHEMA raw TO epl_cleaner;
ALTER ROLE epl_cleaner SET default_transaction_read_only = on;
```

Kiểm tra: `SELECT username, member_of FROM [SHOW USERS];` — `epl_sync` và `epl_cleaner` phải có `member_of` rỗng. Cờ `default_transaction_read_only` chỉ là lớp phụ (người dùng tự `SET` tắt được); **quyền mới là hàng rào thật**.

| User | Dùng để | Vai trò |
|---|---|---|
| `raw_admin` | Quản trị cluster, tạo schema, cấp quyền | `admin` |
| `epl_sync` | Task đồng bộ tự động (trong `.env.cloud`) | Quyền tối thiểu ở trên |
| `epl_cleaner` | Cả nhóm đọc dữ liệu | Chỉ đọc |

Mật khẩu `raw_admin` và `epl_sync` **không** ghi trong tài liệu này; Team Member #3 giữ riêng.

---

## 5. Đồng bộ tự động local → cloud

Script: [scripts/cloud/sync_to_cloud.py](../scripts/cloud/sync_to_cloud.py). Cấu hình đọc từ `.env.cloud` (đã nằm trong `.gitignore`):

```dotenv
CLOUD_DATABASE_URL=postgresql://epl_sync:<MAT_KHAU_EPL_SYNC>@lucid-roc-37268.j77.aws-ap-southeast-1.cockroachlabs.cloud:26257/epl_raw_storage_v2?sslmode=verify-full&sslrootcert=C:/Users/Admin/AppData/Roaming/postgresql/root.crt
```

(Mật khẩu có ký tự `@ : / # ? %` hoặc dấu cách phải mã hóa dạng `%40`, `%3A`...; mật khẩu do console sinh thường chỉ gồm chữ, số, `-`, `_` nên không cần.)

**Cách hoạt động**

- Đọc nguồn trong **một ảnh chụp nhất quán**, chỉ đọc; **không bao giờ ghi vào PostgreSQL local**.
- **Bỏ qua** khi local còn snapshot `in_progress` (ingest đang chạy); lần sau tự bù.
- 5 bảng nhỏ + `ingestion_logs` có dòng bị sửa sau khi tạo (ví dụ `snapshot_runs.status`, `raw_files.parse_state`) nên được **upsert**, dòng không đổi không bị ghi lại.
- `raw_records` chỉ thêm mới: mỗi lần kiểm tra 5 lô mới nhất (mỗi lô 100.000 `record_id`); lô nạp dở sẽ bị xóa và nạp lại.
- **Không xóa** dòng chỉ có ở cloud (chỉ báo cáo).
- **Kiểm tra thay đổi trước:** so "dấu vân tay" dữ liệu local với lần thành công trước; nếu không có gì mới thì kết thúc trong ~1 giây **mà không kết nối cloud** (`SKIPPED_NO_CHANGES`).
- Cuối mỗi lần có thay đổi: kiểm tra khớp số dòng và tổng khóa của 7 bảng, và khớp tổng cột cấu trúc của `raw_records` trong khoảng mới nhất.

**Lịch (Windows Task Scheduler)** — task `EPL Raw Storage - Cloud Sync`, **độc lập** với task ingest `EPL Raw Storage - Safe Revision Check`:

| Trigger | Mô tả |
|---|---|
| 1 | Hằng ngày từ **19:10**, lặp mỗi **30 phút** trong 6 giờ (đến 01:10) |
| 2 | Sau mỗi lần **đăng nhập** Windows, chờ 10 phút, lặp mỗi 30 phút trong 4 giờ (bù khi bật máy muộn, ingest chạy bù) |

Ingest chạy 1–3 phút nên dữ liệu mới thường lên cloud trong khoảng 19:10–19:40. Giới hạn mỗi lần chạy 45 phút, không chạy chồng.

```powershell
# Xem trước (không cài)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\scheduling\install_cloud_sync_task.ps1
# Cài
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\scheduling\install_cloud_sync_task.ps1 -Install
# Gỡ
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\scheduling\install_cloud_sync_task.ps1 -Remove
# Chạy ngay một lượt
Start-ScheduledTask -TaskName 'EPL Raw Storage - Cloud Sync'
```

**Chạy tay và theo dõi**

```powershell
python scripts/cloud/sync_to_cloud.py --dry-run     # chỉ báo cáo, không ghi cloud
python scripts/cloud/sync_to_cloud.py --force       # đồng bộ dù dấu vân tay không đổi
python scripts/cloud/sync_to_cloud.py --full        # so sánh TẤT CẢ lô raw_records (chậm; nên chạy trước buổi demo)
Get-Content reports\cloud_sync\latest.json          # lượt gần nhất
Get-Content reports\cloud_sync\last_success.json    # lần đồng bộ thành công gần nhất
```

| `outcome` | Ý nghĩa |
|---|---|
| `OK` | Đồng bộ và kiểm tra khớp thành công |
| `SKIPPED_NO_CHANGES` | Local không có gì mới; không kết nối cloud |
| `SKIPPED_INGEST_IN_PROGRESS` | Local đang ingest; lần sau sẽ bù |
| `SKIPPED_NO_CLOUD_CONFIG` / `SKIPPED_DISABLED` | Thiếu `.env.cloud` / có file `.cloud_sync_disabled` hoặc biến `EPL_CLOUD_SYNC_DISABLED=1` |
| `CLOUD_UNREACHABLE` / `CLOUD_AUTH_FAILED` | Mất mạng hoặc cluster đã xóa / sai mật khẩu (mã thoát 2) |
| `VERIFY_MISMATCH` | Số liệu hai bên lệch (mã thoát 1) → chạy `--full`, xem `problems` trong `latest.json` |

Log của task nằm ở `reports/scheduled_tasks/*-CloudSync-*` (tự xóa sau 14 ngày); file trạng thái **không chứa mật khẩu**. Lịch chỉ chạy khi máy đã **đăng nhập Windows** và bật, giống task ingest.

**Giới hạn:** dòng bị **xóa** ở local không bị xóa ở cloud (raw storage hầu như chỉ thêm mới); kết nối cloud thất bại không ảnh hưởng ingest.

---

## 6. Tắt cluster sau buổi demo (bắt buộc làm)

Cluster tính phí theo giờ vào credit (khoảng 0,21 USD/giờ, kể cả khi không ai dùng). Credit hết hạn **01/01/2027**.

1. **Gỡ task đồng bộ** để khỏi báo lỗi mỗi 30 phút: `install_cloud_sync_task.ps1 -Remove` (bước này không chạm task ingest).
2. Trên console CockroachDB Cloud: mở cluster → **Actions → Delete cluster**, nhập tên để xác nhận. **Xóa cluster là không khôi phục được**; dữ liệu gốc vẫn còn ở PostgreSQL local và Hugging Face.
3. **Không thêm payment method.** Nếu thêm thẻ khi cluster còn chạy, nó sẽ tiếp tục tính khoảng 152 USD mỗi tháng.
4. Nếu bỏ qua: sau khi hết dùng thử và chưa có thẻ, cluster bị làm chậm/tạm dừng và bị xóa sau 30 ngày ân hạn; bạn không bị trừ tiền.

---

## 7. Điểm khác với PostgreSQL local và các lỗi đã gặp

### 7.1. Khác biệt cần biết khi đọc dữ liệu

| Điểm | PostgreSQL local | CockroachDB cloud |
|---|---|---|
| Thứ tự khóa khi in JSONB ra chuỗi | Theo độ dài khóa rồi bảng chữ cái | Theo bảng chữ cái |
| Cách viết số rất nhỏ trong JSONB | `-0.0000000000000002220446049250313` | `-2.220446049250313E-16` (cùng giá trị) |
| Cột ID | `GENERATED ALWAYS AS IDENTITY` | `GENERATED BY DEFAULT AS IDENTITY` |
| Cổng, mã hóa | 5432, không bắt buộc TLS | 26257, bắt buộc TLS |

Nội dung JSON **giống hệt**; đã kiểm chứng khớp trên mẫu 10.000 dòng rải đều. Nhưng đừng so sánh JSONB bằng chuỗi văn bản hay mã băm của chuỗi giữa hai hệ; hãy `json.loads` rồi so sánh đối tượng.

### 7.2. Lỗi đã gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `psql` chạy mà không hiện gì, thoát mã `-1073740940` | `psql.exe` của MSYS2 bị lỗi bộ nhớ khi thoát | Dùng `scripts/cloud/cloud_sql.py` (psycopg) thay `psql` |
| `psql: warning: extra command-line argument "-c" ignored` | Với `psql`, chuỗi kết nối phải đứng **cuối**, sau các tùy chọn | Đặt `-c ...` trước chuỗi kết nối |
| `cannot insert into column ... GENERATED ALWAYS` khi nạp | Cụm v26.2 không cho ghi ID vào cột `ALWAYS` | Chạy các lệnh `SET GENERATED BY DEFAULT` ở bước 4 |
| `password authentication failed` ngay sau khi đặt lại mật khẩu | Mật khẩu sinh ra chưa được lưu (chưa bấm **Generate & save password**), hoặc đã đặt lại thêm lần nữa | Đặt lại, chờ console báo đã lưu rồi mới copy |
| User "chỉ đọc" lại xóa/sửa được | Console tự gán vai trò `admin` | `REVOKE admin FROM <user>` rồi cấp quyền cụ thể (mục 4.1) |
| Email "used 80% of its provisioned capacity" | Nạp dữ liệu hàng loạt làm CPU tăng; khi chạm 100% lệnh SQL bị làm chậm (không lỗi, không mất dữ liệu) | Không cần tăng capacity; xong nạp tự giảm |
| `AccessBlocked` khi chạy `--records` | Đường dẫn `--path` có ký tự xuống dòng thừa (khi lấy từ biến shell trên Windows) | Gõ đường dẫn trực tiếp, hoặc xóa `\r` khỏi biến |
| `root certificate file ... does not exist` | Chưa tải chứng chỉ, hoặc sai vị trí | Làm lại mục 3.2; kiểm tra `%APPDATA%\postgresql\root.crt` |
| `.env.cloud` bị rỗng, đồng bộ báo `SKIPPED_NO_CLOUD_CONFIG` | Chưa dán dòng `CLOUD_DATABASE_URL` hoặc chưa lưu file | Dán đúng một dòng, lưu file, thử `--dry-run` |

---

## 8. Danh sách file liên quan

| File | Vai trò |
|---|---|
| [scripts/cloud/sync_to_cloud.py](../scripts/cloud/sync_to_cloud.py) | Đồng bộ gia tăng local → cloud |
| [scripts/cloud/migrate_to_cloud.py](../scripts/cloud/migrate_to_cloud.py) | Nạp dữ liệu ban đầu (chạy một lần) |
| [scripts/cloud/cloud_sql.py](../scripts/cloud/cloud_sql.py) | Chạy SQL lên cluster bằng psycopg (thay `psql`) |
| [scripts/scheduling/run_cloud_sync.ps1](../scripts/scheduling/run_cloud_sync.ps1) | File Task Scheduler gọi, ghi log |
| [scripts/scheduling/install_cloud_sync_task.ps1](../scripts/scheduling/install_cloud_sync_task.ps1) | Xem trước / cài / gỡ lịch đồng bộ |
| [sql/schema/raw_schema_v2.sql](../sql/schema/raw_schema_v2.sql) | Schema gốc (dùng nguyên cho cloud) |
| [sql/access/create_raw_reader.sql](../sql/access/create_raw_reader.sql) | Quyền chỉ đọc gốc (cho PostgreSQL local) |
| `.env.cloud` *(không commit)* | `CLOUD_DATABASE_URL` của user `epl_sync` |
