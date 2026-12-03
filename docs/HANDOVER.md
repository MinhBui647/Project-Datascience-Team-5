# Hướng dẫn sử dụng clean_storage trên cloud

- Người **nạp** dữ liệu (tích hợp, làm sạch): đọc mục 1 và 2.
- Người **đọc** dữ liệu (EDA, mô hình, trực quan hoá): đọc mục 1 và 3.

Các lệnh dưới đây dùng PowerShell, chạy tại thư mục gốc của dự án.

---

## 1. Chuẩn bị (làm một lần)

### 1.1. Lấy thông tin mật khẩu tron MAT_KHAU.md


- Mật khẩu của tài khoản đúng vai trò: `epl_clean_writer` (nạp) hoặc `epl_clean_reader` (đọc), xem [MAT_KHAU.md](MAT_KHAU.md).
- File chứng chỉ `root.crt` của cluster.
- Thư mục `clean_storage/` và file `requirements.txt`.

### 1.2. Cài thư viện

Cần Python 3.10 trở lên.

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

`pyarrow` chỉ cần khi nạp file Parquet, `pandas` chỉ cần khi dùng hàm `read_clean()`.

### 1.3. Đặt chứng chỉ

Chép `root.crt` vào `%APPDATA%\postgresql\root.crt`, tức
`C:\Users\<tên_máy>\AppData\Roaming\postgresql\root.crt`.

### 1.4. Tạo file `.env`

Tạo file tên `.env` ở thư mục gốc (ngang hàng thư mục `clean_storage/`), gồm **một dòng**:

```
CLEAN_DATABASE_URL=postgresql://TÀI_KHOẢN:MẬT_KHẨU@lucid-roc-37268.j77.aws-ap-southeast-1.cockroachlabs.cloud:26257/epl_raw_storage_v2?sslmode=verify-full&sslrootcert=C:/Users/TÊN_MÁY/AppData/Roaming/postgresql/root.crt
```

- Thay `TÀI_KHOẢN`, `MẬT_KHẨU`, `TÊN_MÁY`.
- Đường dẫn chứng chỉ dùng dấu `/`. Nếu đường dẫn có dấu cách, chép chứng chỉ sang chỗ khác, ví dụ `C:/certs/root.crt`.
- Lưu file (`Ctrl+S`). **Không đưa `.env` lên git.**
- Tên file phải đúng là `.env`. Notepad hay tự lưu thành `.env.txt`.

Biến môi trường `CLEAN_DATABASE_URL`, nếu có, được ưu tiên hơn file `.env`.

### 1.5. Kiểm tra kết nối

```powershell
.\venv\Scripts\python.exe clean_storage/read_clean.py --list
```

Kết quả đúng: dòng `database: epl_raw_storage_v2 on lucid-roc-... as ...` và danh sách các build.

---

## 2. Nạp dữ liệu (tài khoản `epl_clean_writer`)

### 2.1. Quy tắc cho file

| Quy tắc | Chi tiết |
|---|---|
| Định dạng | `.csv` (UTF-8, có dòng tiêu đề), `.parquet`, `.jsonl` (mỗi dòng một đối tượng JSON) |
| Tên bộ dữ liệu | Lấy từ tên file, đổi thành chữ thường; chỉ gồm chữ không dấu, số, `_` |
| Cột | Tuỳ ý, nhưng mỗi cột phải có tên và không trùng nhau |
| Nội dung | **Toàn bộ bộ dữ liệu**, không phải chỉ phần mới |

Xuất từ pandas nhớ bỏ cột chỉ số:

```python
df.to_csv("data/clean/matches.csv", index=False)
```

Nếu có `qa_report.json` nằm cùng thư mục, nó được lưu kèm. File này nên có dạng:

```json
{"checks": 10, "passed": 10, "failed": []}
```

`failed` khác rỗng hoặc `passed` khác `checks` thì lần nạp bị từ chối.

### 2.2. Bước 1: kiểm tra, chưa ghi gì

```powershell
.\venv\Scripts\python.exe clean_storage/publish_clean.py data/clean/matches.csv data/clean/features.csv --key matches=match_id --key features=match_id --check
```

### 2.3. Bước 2: nạp

Bỏ `--check`, nên thêm ghi chú:

```powershell
.\venv\Scripts\python.exe clean_storage/publish_clean.py data/clean/matches.csv data/clean/features.csv --key matches=match_id --key features=match_id --note "cap nhat vong 12" --raw-snapshot 401
```

| Tuỳ chọn | Ý nghĩa |
|---|---|
| `--key tên=cột` | Bắt buộc cột đó không trống, không trùng. Khoá nhiều cột: `--key t=a,b`. **Phải ghi ở mỗi lần nạp** |
| `--note "..."` | Ghi chú cho lần nạp |
| `--raw-snapshot N` | Số snapshot raw đã dùng làm đầu vào. `401` chỉ là ví dụ, hãy ghi số bạn thật sự dùng; không biết thì bỏ |
| `--qa đường_dẫn` | Dùng báo cáo QA ở chỗ khác |
| `--check` | Chỉ kiểm tra |

Nên **chỉ đích danh từng file**. Truyền cả thư mục thì mọi file `.csv`, `.parquet`, `.jsonl` trong đó đều được nạp, kể cả file trung gian.

### 2.4. Đọc kết quả

| Thông báo | Nghĩa là |
|---|---|
| `LOADED: build <mã> (...)` | Đã nạp. **Ghi lại mã build** |
| `unchanged: <tên>` | Bộ này giống bản mới nhất, không lưu lại |
| `SKIPPED: nothing changed` | Không có gì mới |
| `WARNING: ...` | Vẫn nạp, nhưng cần đọc kỹ |
| `REJECTED: ...` | Không nạp gì; sửa theo lý do được nêu |

Cảnh báo `columns removed`, `column types changed`, `rows dropped` có thể làm hỏng code của người đọc.
Nếu không cố ý, hãy gỡ bản vừa nạp (mục 2.7). Nếu cố ý, báo cho nhóm.

### 2.5. Gắn vào cuối luồng làm sạch

Cách đơn giản nhất là gọi lệnh sau khi pipeline chạy xong:

```python
import subprocess, sys

subprocess.run([sys.executable, "clean_storage/publish_clean.py",
                "data/clean/matches.csv", "data/clean/features.csv",
                "--key", "matches=match_id", "--key", "features=match_id",
                "--note", "pipeline"], check=True)
```

`check=True` làm pipeline dừng nếu bị từ chối hoặc lỗi kết nối.
Môi trường Python chạy pipeline cũng phải cài `requirements.txt`.

### 2.6. Thêm bộ dữ liệu mới

Chỉ cần đưa thêm file vào lệnh nạp, không phải sửa database:

```powershell
.\venv\Scripts\python.exe clean_storage/publish_clean.py data/clean/players.parquet --note "them du lieu cau thu"
```

### 2.7. Nạp nhầm: gỡ và nạp lại

```powershell
.\venv\Scripts\python.exe clean_storage/read_clean.py --list
.\venv\Scripts\python.exe clean_storage/publish_clean.py --withdraw <mã_build>
```

- Gỡ tác động đến **mọi bộ dữ liệu trong build đó**. Người đọc thấy lại bản trước.
- Gỡ nhầm thì bật lại: `--restore <mã_build>`.
- Sửa dữ liệu ở pipeline rồi nạp lại. Không sửa trực tiếp trong database.

---

## 3. Đọc dữ liệu (tài khoản `epl_clean_reader`)

### 3.1. Xem đang có gì

```powershell
.\venv\Scripts\python.exe clean_storage/read_clean.py --list
```

### 3.2. Đọc trong Python

Chạy từ thư mục gốc của dự án:

```python
import sys
sys.path.insert(0, "clean_storage")
from read_clean import read_clean

matches = read_clean("matches")              # bản mới nhất
print(matches.shape, matches.attrs["build_id"])

old = read_clean("matches", build_id="<mã_build>")   # một bản cố định
```

- Kiểu cột giống như khi đọc file CSV bằng `pandas.read_csv`.
- Cột ngày là chữ; đổi bằng `pd.to_datetime(matches["date"])`.
- Mã có số 0 ở đầu (ví dụ `007`) sẽ bị pandas đọc thành số `7`.
- **Ghi lại `build_id`** trong báo cáo hoặc lúc huấn luyện mô hình, để chạy lại đúng dữ liệu đó.

### 3.3. Xuất ra file CSV

```powershell
.\venv\Scripts\python.exe clean_storage/read_clean.py --out data/clean
.\venv\Scripts\python.exe clean_storage/read_clean.py --out data/clean --dataset matches
.\venv\Scripts\python.exe clean_storage/read_clean.py --out data/old --build <mã_build>
```

File cùng tên trong thư mục đích **bị ghi đè**. Dùng cách này cho code đang đọc file CSV sẵn.

Lệnh này chỉ xuất các bảng dữ liệu, không xuất `qa_report.json`. Cần báo cáo QA thì lấy bằng SQL:

```sql
SELECT qa_report FROM clean.builds
WHERE is_published AND qa_report IS NOT NULL
ORDER BY published_at DESC LIMIT 1;
```

### 3.4. Truy vấn SQL

Kết nối bằng `psql` hoặc công cụ hỗ trợ CockroachDB, dùng cùng chuỗi kết nối trong `.env`.
Mỗi giá trị lấy bằng `data->>'tên_cột'` (kết quả là chữ), cần số thì ép kiểu.

Xem các bộ dữ liệu đang có:

```sql
SELECT dataset, row_count, build_id, published_at FROM clean.latest_datasets ORDER BY dataset;
```

Xem các cột của một bộ:

```sql
SELECT c->>'name' AS cot, c->>'type' AS kieu
FROM clean.latest_datasets, jsonb_array_elements(column_list) AS c
WHERE dataset = 'matches';
```

Đọc dữ liệu:

```sql
SELECT data->>'date'               AS date,
       data->>'home_team'          AS home_team,
       data->>'away_team'          AS away_team,
       (data->>'home_goals')::INT  AS home_goals,
       (data->>'away_goals')::INT  AS away_goals
FROM clean.latest_records
WHERE dataset = 'matches' AND data->>'season' = (
      SELECT max(data->>'season') FROM clean.latest_records WHERE dataset = 'matches')
ORDER BY date DESC
LIMIT 10;
```

Luôn lọc `dataset = '...'`, vì view chứa mọi bộ dữ liệu.

---

## 4. Lỗi thường gặp

| Thông báo | Cách xử lý |
|---|---|
| `CLEAN_DATABASE_URL is not set` | Chưa có hoặc chưa lưu file `.env`, hoặc đặt sai thư mục |
| `password authentication failed` | Sai tài khoản hoặc mật khẩu trong chuỗi kết nối |
| `root certificate file ... does not exist` | Sai đường dẫn `sslrootcert` (mục 1.3, 1.4) |
| Kết nối bị treo hoặc `timeout` | Kiểm tra mạng; hỏi quản trị viên về danh sách IP được phép |
| `permission denied for table` | Đang dùng tài khoản đọc để nạp, hoặc ngược lại thiếu quyền |
| `ModuleNotFoundError` | Chưa cài thư viện, hoặc không chạy bằng Python trong `venv` |
| `QA not passed` | Sửa lỗi dữ liệu rồi tạo lại `qa_report.json` |
| `unnamed or repeated column` | Xuất CSV với `index=False`, đổi tên cột trùng |
| `no published data for ...` | Sai tên bộ dữ liệu, hoặc bản đó đã bị gỡ; xem bằng `--list` |

Khi gửi thông báo lỗi để nhờ hỗ trợ, **xoá mật khẩu** trước khi gửi.
