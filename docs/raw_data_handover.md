# EPL Raw Storage V2 — Raw Data Access / Cleaning Handover

## Purpose

This is a **read-only, bounded access interface** for Team Member #2 (Cleaning). It does not clean, relabel, aggregate, or rewrite raw data. It does **not** automatically run the existing Cleaning pipeline. The team's already-cleaned data in the Hugging Face `clean` folder remains maintained by the Cleaning owner.

## Verified source data (2026-12-04)

- Database: `epl_raw_storage_v2` (PostgreSQL local; read-only replica on CockroachDB Cloud, see [CLOUD_DEPLOYMENT.md](CLOUD_DEPLOYMENT.md)).
- Latest completed snapshot: `403`, HF revision `1301b139fb7ab61f0d5bfff9bf3caf39370ea591`. The snapshot ID grows with every ingest; get the newest with
  `SELECT max(snapshot_id) FROM raw.snapshot_runs WHERE status = 'completed';`
- Full manifest: 1,131 files; Raw scope: 804 unique file observations.
- Logical record references: 8,512,147 (includes reuse; **not** the number newly inserted by an update). Physical rows in `raw.raw_records`: 8,521,646.
- Format breakdown (snapshot 403): 89 CSV, 9 CSV.GZ, 704 JSON, 2 TAR.GZ.
- Sources added on 2026-12-04: `whoscored` (129 match files and 168 missing-player files) and `heatmap` (2 JSON files). Per-source counts: [CLOUD_DEPLOYMENT.md](CLOUD_DEPLOYMENT.md), section 2.1.
- Not in Raw Storage: `clean/`, `who_scored_26_27/` (same matches as `matches/whoscored/`) and the `.svg` drawings under `heatmaps/`.
- Source layout changed on 2026-12-04: WhoScored match JSON was replaced upstream by HTML (supported since 2026-12-05: one `html_document` record per page, `raw_data->>'html'`) and heatmap samples were dropped; read snapshot `403` for them. `missing_player` files now live under `missing_player/` in newer snapshots.
- JSONB source column: `raw.raw_records.raw_data`.

## Prerequisites

Run from the repository root with Python venv, PostgreSQL connection config and existing `scripts.tools.incremental_completed_snapshot_audit.db_parameters(readonly=True)` from M4.

To read from the shared cloud replica instead of a local PostgreSQL, follow [CLOUD_DEPLOYMENT.md](CLOUD_DEPLOYMENT.md) (connection settings, CA certificate, `PGSSLMODE=verify-full`); the commands below are identical.

## Commands (Windows PowerShell)

Inspect up to five raw files, without reading record bodies:

```powershell
& .\venv\Scripts\python.exe -B -m scripts.access.raw_data_access --list-files --snapshot-id 403 --limit 5
```

Use the exact `relative_path` returned by that command to sample one or two records:

```powershell
& .\venv\Scripts\python.exe -B -m scripts.access.raw_data_access --records --snapshot-id 403 --path 'COPY_RELATIVE_PATH_HERE' --limit 2
```

Results include `raw_data` (original JSONB), record/file IDs, record locator, optional archive member ID, league/season, temporal and metadata evidence. Timestamps are formatted in ISO 8601. `next_after_path` and `next_after_record_id` are continuation cursors, not record counts. Reuse them in the next command (`--after-path`, `--after-record-id`). A `null` continuation cursor means no more rows on that query.

Example using pages in a consumer program:

```python
from scripts.access.raw_data_access import connect_readonly, verify_readonly, records_page

with connect_readonly() as conn:
    with conn.cursor() as cur:
        verify_readonly(cur)
        cursor = 0
        while True:
            page = records_page(cur, snapshot_id=403,
                relative_path='REPLACE_WITH_OBSERVED_PATH', limit=20,
                after_record_id=cursor)
            for record in page['records']:
                process_original_jsonb(record['raw_data'])  # Your Cleaning callback
            cursor = page['next_after_record_id']
            if cursor is None:
                break
```

The sample `process_original_jsonb` is a placeholder owned by the Cleaning team, not an implemented function. For production Cleaning, use a dedicated read-only database user with SELECT-only privileges and appropriate snapshot retention coordination.

## Guarantees and limits

- Snapshot must be `completed`; each requested path must belong to that exact snapshot.
- File membership is resolved by `raw.file_observations`, then versioned raw JSONB records are read via `raw.raw_records.file_id`. This supports reused immutable file versions.
- Strict PostgreSQL `transaction_read_only=on`; *only* parameterized SELECT statements; no raw export file is created by this CLI.
- Keyset pagination: maximum 50 rows per query and maximum 8 MiB JSON response; reduce `--limit` for unusually large JSON documents.
- **WhoScored match files cannot be read through the CLI:** one record prints above the 8 MiB budget even with `--limit 1`. Use `records_page()` from Python, or SQL that extracts only the needed fields ([CLOUD_DEPLOYMENT.md](CLOUD_DEPLOYMENT.md), section 3.6).
- No guarantee that per-file `record_id` values are contiguous or start at 1; use the returned continuation cursor.
- Large 8.5M reference count is metadata, not a full export. This is a bounded handover adapter and smoke-testable read interface.
- A shared database or a provisioned read-only DB account is needed; a GitHub clone does not contain the database data. The shared read-only account lives on CockroachDB Cloud ([CLOUD_DEPLOYMENT.md](CLOUD_DEPLOYMENT.md)); it lasts only until the trial cluster is deleted (credit expires 2027-01-01).
- The Windows scheduler task `EPL Raw Storage - Safe Revision Check` (19:00 daily) runs `auto_ingest --run` (see [OPERATIONS.md](OPERATIONS.md)); it ingests into the **local** PostgreSQL, and the `EPL Raw Storage - Cloud Sync` task copies the result to the cloud replica. Neither runs Cleaning.

## Team acceptance

1. Run `--list-files` against a completed snapshot.
2. Run `--records` for a returned `relative_path` and verify `raw_data` is JSONB-compatible.
3. Inspect output format and use keyset cursors in Cleaning integration.
4. Report any necessary field projections to the Raw Storage owner without changing immutable raw data.



---

## Kết nối từ xa — Cloud (CockroachDB)

Raw Storage không còn truy cập qua Tailscale tới máy Team Member #3. Bản sao **chỉ đọc** của `epl_raw_storage_v2` được đặt trên CockroachDB Cloud và đồng bộ tự động từ PostgreSQL local sau mỗi lần ingest (thường trong 19:10–19:40).

Toàn bộ hướng dẫn kết nối nằm ở **[CLOUD_DEPLOYMENT.md](CLOUD_DEPLOYMENT.md)**:

- Thông tin kết nối (host, cổng `26257`, user chỉ đọc `epl_cleaner`) và cách tải chứng chỉ CA.
- Cấu hình `.env`, biến `PGSSLMODE=verify-full`, lệnh kiểm tra `--list-files` / `--records`.
- Quy tắc dùng (chỉ đọc, luôn lọc theo `file_id`/`snapshot_id` và phân trang) và các lỗi thường gặp.

### Phương án dự phòng khi cloud đã bị xóa

Khi cluster cloud hết hạn hoặc bị xóa (sau 01/01/2027), vẫn đọc được trực tiếp PostgreSQL local của Team Member #3 qua Tailscale (**chỉ hoạt động khi máy Team Member #3 bật**; luật `pg_hba` cho user chỉ đọc `epl_cleaner` từ dải Tailscale đã được cấu hình sẵn):

1. Cài Tailscale (https://tailscale.com/download), đăng nhập và chấp nhận lời mời chia sẻ thiết bị từ Team Member #3.
2. Kiểm tra mạng: `Test-NetConnection <TAILSCALE_IP_TEAM_MEMBER_3> -Port 5432` phải ra `TcpTestSucceeded : True`.
3. Sửa `.env`: `DB_HOST=<TAILSCALE_IP_TEAM_MEMBER_3>`, `DB_PORT=5432`, `DB_NAME=epl_raw_storage_v2`, `DB_USER=epl_cleaner`, `DB_PASSWORD=<do Team Member #3 gửi riêng>`. Kết nối này không dùng TLS nên **không** đặt `PGSSLMODE` và không cần chứng chỉ.
4. Chạy lại các lệnh `--list-files` / `--records` ở trên.

Lưu ý:

- Cloud chạy bằng gói dùng thử, **hết hạn 01/01/2027** và sẽ bị xóa sau buổi trình bày; sau đó mọi kết nối sẽ thất bại.
- Cloud chỉ cập nhật khi máy Team Member #3 bật; dữ liệu có thể chậm hơn PostgreSQL local đến lần đồng bộ gần nhất.
- Không ghi mật khẩu vào file đã được git theo dõi (ngoại lệ có chủ đích: tài khoản chỉ đọc trong `CLOUD_DEPLOYMENT.md`).
