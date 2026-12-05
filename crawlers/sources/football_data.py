"""Football-Data.co.uk CI daily source adapter.

Public CI source: plain HTTP CSV, no browser. Overwrites single-file current-season
snapshot and pins artifacts by sha256. Historical crawling lives separately in ``crawlers.history``.
"""

from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Any

from crawlers.sources.base import CaptureBuilder, CapturePlan, HttpGetter, default_http_get, log_progress
from crawlers.sources.budget import acquire
from crawlers.paths import RuntimePaths

BASE_URL = "https://www.football-data.co.uk/mmz4281/{code}/E0.csv"
HOST = "www.football-data.co.uk"
HEADERS = {"User-Agent": "Mozilla/5.0", "Accept": "text/csv,*/*"}


def _season_code(season_label: str) -> str:
    # "2026_2027" -> "2627"
    parts = season_label.replace("-", "_").split("_")
    start = int(parts[0])
    return f"{start % 100:02d}{(start + 1) % 100:02d}"


def _row_count(content: bytes) -> int:
    for encoding in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            text = content.decode(encoding)
        except UnicodeDecodeError:
            continue
        try:
            reader = csv.reader(io.StringIO(text))
            header = next(reader, None)
            if not header or not any(col.strip() for col in header):
                return 0
            return sum(1 for row in reader if any(cell.strip() for cell in row))
        except Exception:
            continue
    return 0


def _looks_like_csv(content: bytes) -> bool:
    head = content[:256].lstrip().lower()
    if not head:
        return False
    if head.startswith((b"<!doctype", b"<html", b"<head", b"<body")):
        return False
    return b"," in content[:1024]


class FootballDataSource:
    source_id = "football_data"
    scope = "ci"
    supported_modes = ("daily", "backfill")

    def __init__(self, http_get: HttpGetter | None = None) -> None:
        self._http = http_get or default_http_get

    # ---- plan ----
    def _seasons(self, season_label: str) -> list[tuple[int, str]]:
        start_year = int(season_label.replace("-", "_").split("_")[0])
        return [(start_year, _season_code(season_label))]

    def plan(self, *, mode: str, paths: RuntimePaths, season_label: str = "2026_2027") -> dict[str, Any]:
        items = []
        for _, code in self._seasons(season_label):
            items.append({
                "season_code": code,
                "url": BASE_URL.format(code=code),
                "target": str(paths.raw_dir / "football_data_co_uk" / f"football_data_raw_{code}.csv"),
                "auto_download_policy": "single_file_overwrite",
            })
        return CapturePlan(self.source_id, self.scope, mode, season_label,
                           tuple(items), notes="Official results/odds backbone; HTTP only.").to_dict()

    # ---- execute ----
    def execute(self, *, mode: str, paths: RuntimePaths, season_label: str = "2026_2027",
                sync_hf: bool = False, worker_id: int | None = None, capture_id: str | None = None) -> Any:
        builder = CaptureBuilder(source=self.source_id, scope=self.scope, mode=mode,
                                 data_dir=paths.data_dir, capture_work_dir=paths.capture_work_dir,
                                 worker_id=worker_id)
        raw_dir = paths.raw_dir / "football_data_co_uk"
        raw_dir.mkdir(parents=True, exist_ok=True)
        current_code = _season_code(season_label)
        targets = self._seasons(season_label)
        log_progress(
            self.source_id,
            "Mode",
            f"Du lieu file don (football_data_raw_{current_code}.csv) -> uu tien tai moi & ghi de HF. Tam tai: {raw_dir}",
        )

        total = len(targets)
        failed_codes: list[str] = []
        for idx, (start, code) in enumerate(targets, 1):
            url = BASE_URL.format(code=code)
            target = raw_dir / f"football_data_raw_{code}.csv"
            log_progress(self.source_id, f"Crawl {idx}/{total}", f"Dang tai mua {code} tu {url}...")
            try:
                acquire(HOST)
                content = self._http(url, headers=HEADERS, timeout=30)
            except Exception as exc:  # noqa: BLE001
                failed_codes.append(f"{code}:{type(exc).__name__}")
                log_progress(self.source_id, f"Crawl {idx}/{total}", f"Loi tai mua {code}: {exc}")
                continue
            if not content or not _looks_like_csv(content):
                failed_codes.append(f"{code}:invalid_csv")
                log_progress(self.source_id, f"Crawl {idx}/{total}", f"Bo qua mua {code}: noi dung rong hoac khong phai CSV.")
                continue
            rows = _row_count(content)
            if rows <= 0:
                failed_codes.append(f"{code}:zero_rows")
                log_progress(self.source_id, f"Crawl {idx}/{total}", f"Bo qua mua {code}: CSV co 0 dong du lieu (tranh ghi de file rong).")
                continue
            tmp = target.with_suffix(".csv.tmp")
            tmp.write_bytes(content)
            tmp.replace(target)
            builder.add_file(target, "csv", hf_path=f"raw_data/football_data_co_uk/{target.name}",
                             source_record_id=f"football_data:{code}", artifact_version="1")
            log_progress(self.source_id, f"Crawl {idx}/{total}", f"Da luu tam {target} ({rows} dong, {len(content) / 1024:.1f} KB)")
            if code == current_code:
                season_dest = paths.current_raw_dir / f"football_data_raw_{code}.csv"
                season_dest.parent.mkdir(parents=True, exist_ok=True)
                season_dest.write_bytes(content)
                builder.add_file(season_dest, "csv", hf_path=f"2026_2027_new/{season_dest.name}",
                                 source_record_id=f"football_data:{code}:current", artifact_version="1")
        if failed_codes:
            return builder.build(
                capture_id=capture_id or f"football_data_{mode}",
                completed=False,
                blocked_reason=f"football_data failed {len(failed_codes)}/{total} snapshot(s): {failed_codes[:5]}",
            )
        if not builder.artifacts:
            return builder.build(
                capture_id=capture_id or f"football_data_{mode}", completed=False,
                blocked_reason="football_data: no valid CSV snapshots downloaded",
            )
        return builder.build(capture_id=capture_id or f"football_data_{mode}")
