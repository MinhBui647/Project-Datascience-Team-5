# Operations Runbook — EPL Raw Storage V2

Luồng vận hành hiện tại là `auto_ingest --run`: phát hiện revision mới trên Hugging Face, ingest JSON/CSV/HTML và Controlled Auto-Recovery. Windows Task Scheduler gọi luồng này lúc **19:00 UTC+7 mỗi ngày**. Các module monitor và supervised vẫn phục vụ kiểm tra chuyên biệt.

## 1. Điều kiện triển khai

Chạy tại thư mục gốc dự án, dùng Python **3.11** trong `venv/`. Cần PostgreSQL `epl_raw_storage_v2`, schema V2, registry nguồn, ít nhất một snapshot completed làm baseline, và các archive của baseline có đủ byte đã xác minh.

`.env` chứa cấu hình kết nối, `.env.v2` phải đặt `DB_NAME=epl_raw_storage_v2`. Hai file này, `raw-archive-v2/` và checkpoint/journal trong `reports/` thuộc dữ liệu triển khai. Clone GitHub chỉ mang source/config mẫu/DDL; không mang dữ liệu PostgreSQL, archive hay secrets.

```powershell
# Chỉ cần khi tạo môi trường mới.
py -3.11 -m venv venv
& .\venv\Scripts\python.exe -m pip install -r requirements.txt
& .\venv\Scripts\python.exe -B -m pip check
```

Dựng schema từ `sql/schema/raw_schema_v2.sql` theo điều kiện guard của từng script (schema `handover` của M4.4 đã được gỡ khỏi source; DB cũ còn schema này thì không cần xóa). Fresh-DB bootstrap đầy đủ chưa được nghiệm thu; không lấy CLI incremental làm công cụ nạp baseline lần đầu. Khi chuyển thư mục mà giữ DB cũ, xem phần restore archive trong [AUTOMATED_INGEST.md](AUTOMATED_INGEST.md).

## 2. Lệnh thường dùng

```powershell
# Đọc kết quả lượt gần nhất trước khi tạo báo cáo check mới.
& .\venv\Scripts\python.exe -B -m scripts.orchestration.auto_ingest --status

# Xem kế hoạch/checkpoint/fence, không ghi PostgreSQL.
& .\venv\Scripts\python.exe -B -m scripts.orchestration.auto_ingest --check

# Chạy ingest hoặc tiếp tục revision đang dở bằng recovery đã kiểm chứng.
& .\venv\Scripts\python.exe -B -m scripts.orchestration.auto_ingest --run
```

| Kết quả | Diễn giải |
|---|---|
| `SKIPPED_CURRENT` | Revision đã có snapshot completed; không ingest trùng |
| `SKIPPED_NO_RAW_CHANGES` | Revision đổi nhưng file thuộc Raw không đổi |
| `READY_TO_INGEST` | Chế độ check có kế hoạch hoặc state đang chờ xử lý |
| `COMPLETED` | Ingest và independent audit đã hoàn tất |
| `BLOCKED` | Đọc `recovery_status`, `intervention_required`, `reason_code`, `failed_stage` và `next_action` |

`--status` in lại receipt gần nhất, nên trường `mode` vẫn là `run` hoặc `check` của lượt đã lưu. `write_authorized=true`, `write_executed=false` cùng `SKIPPED_CURRENT` là kết quả hợp lệ. `steps=[]`, `retry_events=[]`, `recovery_status=NOT_NEEDED` nghĩa là không cần ghi/retry trong lượt đó.

`--check` lưu receipt mới và thay `reports/auto_ingest/latest.json`; hãy đọc `--status` trước nếu cần kiểm tra kết quả lượt tự động. Khi task vẫn `Running`, receipt gần nhất có thể còn là lượt trước. Đối chiếu timestamp, `mode`, receipt từng lượt và log wrapper để xác nhận đúng lần chạy.

## 3. Task Scheduler 19:00

Task giữ tên `EPL Raw Storage - Safe Revision Check`, action hiện là `run_windows_task.ps1 -Mode AutoIngest`. Tên task được giữ để nâng cấp lịch cũ; chế độ thực thi xác định bởi action.

```powershell
# Xem trước, chưa đăng ký.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\scheduling\install_windows_task.ps1 `
    -Mode AutoIngest -At '19:00'

# Đăng ký mới; nếu task đã có thì thêm -Replace.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\scheduling\install_windows_task.ps1 `
    -Mode AutoIngest -At '19:00' -Replace -Install

# Kích hoạt một lượt ngay.
Start-ScheduledTask -TaskName 'EPL Raw Storage - Safe Revision Check'

# Xem action, kết quả và lần chạy tiếp theo.
$taskName = 'EPL Raw Storage - Safe Revision Check'
(Get-ScheduledTask -TaskName $taskName).Actions
Get-ScheduledTaskInfo -TaskName $taskName |
    Select-Object LastRunTime,LastTaskResult,NextRunTime
```

Windows dùng SE Asia Standard Time, UTC+07:00. Task cần phiên Windows đã đăng nhập, máy và PostgreSQL hoạt động, có mạng. `StartWhenAvailable` hỗ trợ chạy bù, `IgnoreNew` tránh chồng task, giới hạn task 12 giờ. Task Scheduler không restart mù; runner quyết định retry bằng evidence. Giữ thư mục triển khai ổn định hoặc cập nhật lại action khi di chuyển dự án.

Installer mặc định `-Mode Check` để giữ tương thích lời gọi cũ. Muốn ingest định kỳ phải chọn rõ `-Mode AutoIngest`. Lịch đang cài không cần đăng ký lại khi chỉ cập nhật source recovery ở cùng đường dẫn.

### Sau khi đổi tên hoặc di chuyển thư mục

Task Scheduler lưu đường dẫn tuyệt đối trong action và working directory. Đổi tên thư mục không tự cập nhật task; lỗi `0x8007010B` có thể xuất hiện khi working directory cũ không còn tồn tại. Khi task đã dừng, mở PowerShell tại thư mục dự án mới và đăng ký lại:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\scheduling\install_windows_task.ps1 `
    -Mode AutoIngest -At '19:00' -Replace -Install

$taskName = 'EPL Raw Storage - Safe Revision Check'
(Get-ScheduledTask -TaskName $taskName).Actions |
    Select-Object Arguments,WorkingDirectory
Get-ScheduledTaskInfo -TaskName $taskName |
    Select-Object LastRunTime,LastTaskResult,NextRunTime
```

Installer lấy đường dẫn mới từ vị trí script. Kiểm tra cả `Arguments` và `WorkingDirectory` cùng trỏ tới thư mục hiện tại. Có thể dùng `Start-ScheduledTask` như trên để chạy bù; `COMPLETED` và audit của receipt mới xác nhận ingest hoàn tất. `LastTaskResult=0` cũng có thể ứng với lượt bỏ qua hợp lệ khi không có dữ liệu mới.

Môi trường `venv/` cũng có thể còn đường dẫn cũ trong activation script và launcher như `pip.exe`, dù `venv\Scripts\python.exe` vẫn chạy. Kiểm tra cả `python.exe -m pip --version`, `pip.exe --version` và activation; sửa launcher hoặc tạo lại môi trường tại vị trí mới nếu cần. Cấu hình task và môi trường Python là thiết lập local; GitHub lưu script cài đặt và hướng dẫn, không mang theo các thiết lập này.

Lần khôi phục ngày 25/10/2026 đã được kiểm chứng bằng lượt chạy bù tạo snapshot **#369**; xem [bằng chứng ingest](AUTOMATED_INGEST.md#91-khôi-phục-sau-đổi-tên-thư-mục).

## 4. Recovery và báo cáo

Policy mặc định tối đa 3 lần thử, backoff+jitter cơ sở 2 giây, trần 30 giây. Đọc/chuẩn bị/preflight an toàn có thể retry. Writer chỉ được replay khi child đã thoát với lỗi tạm thời được allowlist và audit mới xác nhận stage thiếu nhưng hợp lệ. Stage đã commit được bỏ qua sau xác minh; registration đã commit có thể dựng lại REGISTERED checkpoint khi có terminal evidence.

| Recovery status | Hành động |
|---|---|
| `NOT_NEEDED`, `RECOVERED` | Không cần can thiệp |
| `RESUME_AVAILABLE` | Dùng `--run` để tiếp tục revision đã pin |
| `RETRY_EXHAUSTED` | Lỗi tạm thời ở thao tác an toàn hết lượt hiện tại; lần chạy tiếp theo có thể tiếp tục |
| `DEFERRED_BUSY` | Đợi worker giữ khóa kết thúc |
| `MANUAL_INTERVENTION_REQUIRED` | Đối soát lỗi dữ liệu/quyền/config/journal hoặc writer không rõ kết quả |

Giữ nguyên `active.json`, PLANNED/PREPARED/REGISTERED, claim/result M5 và recovery ledger. Budget writer không reset giữa các lượt. Không xóa journal, đổi hash pin hoặc gọi writer M4 trực tiếp để vượt fence. Xem [CONTROLLED_AUTO_RECOVERY.md](CONTROLLED_AUTO_RECOVERY.md) cho reason code, cấu trúc attempt và quy tắc xử lý.

| Vị trí local | Nội dung |
|---|---|
| `reports/auto_ingest/latest.json` | Kết quả gần nhất cho `--status` |
| `reports/auto_ingest/runs/<run_id>/` | Receipt và log từng DB stage/preflight/attempt |
| `reports/auto_ingest/recovery/` | Ledger recovery create-only |
| `reports/m4_6_runs/<revision>/` | Checkpoint M4 bất biến |
| `reports/m5_write_attempts/` | M5 claim/result gốc |
| `reports/scheduled_tasks/` | stdout/stderr/status của wrapper Windows |

Các artifact này không có sẵn trong GitHub checkout. Timestamp receipt dùng UTC; lịch kích hoạt dùng giờ Windows local.

## 5. Monitor và supervised chuyên biệt

`unified_incremental_runner --check` chỉ phát hiện revision và trả `REVIEW_*`, không ingest. `supervised_pipeline_runner --plan`/`--execute-one-stage` xử lý một stage với digest và xác nhận tương ứng; không dùng CLI này làm action lịch 19:00.

Trong điều tra chuyên sâu, đọc `--help`, dùng target SHA40 và baseline/evidence đã xác minh. Các công cụ cũ không tự hiểu mọi recovery attempt bổ sung; đối chiếu cả M5 journal gốc và ledger mới trước khi kết luận kết quả.

## 6. Bàn giao cho Cleaning

```powershell
# Snapshot #403 là ví dụ đã nghiệm thu, không phải ID cố định trên mọi máy.
& .\venv\Scripts\python.exe -B -m scripts.access.raw_data_access --list-files --snapshot-id 403 --limit 5
& .\venv\Scripts\python.exe -B -m scripts.access.raw_data_access --records --snapshot-id 403 `
    --path '2026_2027_new/football_data_raw_2627.csv' --limit 2
```

Chỉ đọc completed snapshot, dùng đúng observed path và cursor để phân trang. Mỗi trang tối đa 50 record/8 MiB. Cleaning sở hữu phần chuyển đổi dữ liệu; Raw không chạy Cleaning hay huấn luyện model. Chi tiết: [raw_data_handover.md](raw_data_handover.md).

## 7. Kiểm thử, CI và source pins

```powershell
& .\venv\Scripts\python.exe -m pip install -r requirements.txt
& .\venv\Scripts\python.exe -B -m scripts.verification.check_repository
& .\venv\Scripts\python.exe -B -m unittest discover -s tests -p 'test_*.py'
```

`check_repository` kiểm cú pháp Python, JSON config, byte SHA256 của 6 source M4, link Markdown và YAML/action pins. `.gitattributes` giữ LF cho sáu file đó. Nếu hash sai, đối chiếu source; không sửa hằng số pin để vượt kiểm chứng.

`tests/` được giữ local và bỏ qua bởi Git; lệnh unittest trên cần thư mục test có sẵn. [CI GitHub](../.github/workflows/ci.yml) chạy kiểm tra source/docs/workflow và CLI imports trên Windows/Linux, bỏ qua bước unittest khi checkout không có test. [Workflow ingest thủ công](../.github/workflows/raw-ingest.yml) cần self-hosted runner nối tới deployment có dữ liệu.

## 8. Dataset private, phạm vi Raw và giới hạn

### 8.1. Token Hugging Face

Dataset `Toibinguz/epl-premier-league-dataset` chuyển sang **private** ngày 03/12/2026. Repo thuộc tài khoản cá nhân nên chủ dataset phải cấp token: loại **Fine-grained**, chỉ chọn đúng dataset này và **chỉ quyền đọc**. Không dùng token quyền ghi, không ghi token vào `.env`, tài liệu, commit hay tin nhắn công khai. Ingest chỉ đọc và tải file.

Đăng nhập một lần bằng đúng user Windows chạy task (task tự dùng token đã lưu):

```powershell
$s = Read-Host "Dan token HF" -AsSecureString
.\venv\Scripts\hf.exe auth login --force --token ([System.Net.NetworkCredential]::new('', $s).Password)
Remove-Variable s

# Kiểm tra đọc được dataset
.\venv\Scripts\python.exe -c "from huggingface_hub import HfApi; i=HfApi().repo_info('Toibinguz/epl-premier-league-dataset', repo_type='dataset'); print('OK', i.sha[:8])"
```

Lỗi `401`, `404` hoặc `RepositoryNotFoundError` nghĩa là chưa đăng nhập, token đã bị thu hồi/hết hạn hoặc token không có quyền trên dataset.

### 8.2. Đường dẫn dài trên Windows

Một số đường dẫn trong cache tải về dài hơn 260 ký tự. Máy ingest phải bật hỗ trợ đường dẫn dài (PowerShell **Run as administrator**), nếu không sẽ gặp `FileNotFoundError` ở bước `CACHE_AND_ARCHIVE_PREPARATION`:

```powershell
Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -Type DWord
```

### 8.3. File nào được nạp

| Vị trí trên Hugging Face | Xử lý |
|---|---|
| `raw_data/<nguồn>/...` | Nạp; nguồn là tên thư mục con (phải đã đăng ký trong `raw.raw_sources`) |
| `2026_2027_new/matches/{fotmob,understat}/` | Nạp, nguồn cùng tên |
| `missing_player/` (gốc repo, từ 04/12/2026) | Nạp, nguồn `whoscored` |
| `2026_2027_new/matches/{whoscored,missing_player}/*.json` | Nạp, nguồn `whoscored` |
| `2026_2027_new/matches/whoscored/*.html` | Nạp (từ 05/12/2026), nguồn `whoscored`; mỗi trang là 1 bản ghi `html_document` dạng `{"html": "<toàn bộ trang>"}` |
| `2026_2027_new/schedule_NNNN.json` | Nạp, nguồn `whoscored` |
| `2026_2027_new/heatmaps/**/*.json` | Nạp, nguồn `heatmap` |
| `2026_2027_new/heatmaps/**/*.svg` | Bỏ qua (ảnh vẽ, không phải dữ liệu) |
| `2026_2027_new/<tên file>` | Nạp nếu tên bắt đầu bằng `fpl_` hoặc chứa `football_data`, `weather`, `fotmob`, `understat` |
| `clean/`, `who_scored_26_27/`, `README.md`, `.gitattributes` | Ngoài phạm vi Raw |
| Còn lại | **Chặn cả revision**, không ghi database |

Giới hạn: định dạng mới/thay đổi chỉ JSON, CSV và HTML (HTML chỉ nhận trang WhoScored, UTF-8); JSON và HTML 16 MiB/file; CSV 64 MiB và 250.000 record/file; tổng một plan 768 MiB.

### 8.4. Quy ước với người phụ trách crawl

- Chỉ **thêm hoặc cập nhật**. **Không xóa, không đổi tên** file đã nạp: lượt ingest sẽ bị chặn.
- Báo trước khi thêm thư mục, nguồn hoặc định dạng mới.

**File bị gỡ đã được duyệt.** Nếu việc xóa/chuyển chỗ là chủ đích, ghi đúng đường dẫn và mã nội dung đang lưu (`lfs_sha256`, nếu không có thì `git_blob_id`) vào [acknowledged_removals.json](../config/acknowledged_removals.json). Chỉ các mục khớp cả hai mới được bỏ khỏi snapshot mới; mọi file thiếu khác vẫn chặn. Snapshot cũ giữ nguyên file và bản ghi.

Ngày 05/12/2026 đã duyệt 299 file của commit `4c120922`: 168 file `missing_player` (chuyển ra gốc repo), 129 trận WhoScored dạng JSON (thay bằng HTML) và 2 file heatmap. Cần dữ liệu cũ thì đọc **snapshot 403**.

Database tạo trước ngày 05/12/2026 cần chạy một lần [001_add_html_format.sql](../sql/migrations/001_add_html_format.sql) để nhận định dạng `html`.

### 8.5. Thêm một nguồn mới

1. Thêm quy tắc trong [hf_manifest_v2.py](../scripts/discovery/hf_manifest_v2.py) (`source_from_path`).
2. Đăng ký một dòng trong `raw.raw_sources` (`source_code`, `source_name`).
3. Chạy `auto_ingest --check`, rồi mới `--run`. Đồng bộ cloud tự chép dòng nguồn mới.

Nếu phải đổi phạm vi Raw, sửa `in_raw_scope` trong [check_raw_updates.py](../scripts/incremental/check_raw_updates.py). Sáu file M4 được khóa SHA256: sửa một trong số đó thì phải rà soát lại và cập nhật `M4_PINNED_SHA256` có chủ đích.
