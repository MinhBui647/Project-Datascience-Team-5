"""Fantasy Premier League CI source adapter (bootstrap-static + fixtures)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from crawlers.sources.base import CaptureBuilder, CapturePlan, HttpGetter, default_http_get, log_progress
from crawlers.sources.budget import acquire
from crawlers.paths import RuntimePaths

BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
FIXTURES_URL = "https://fantasy.premierleague.com/api/fixtures/"
HOST = "fantasy.premierleague.com"
HEADERS = {"User-Agent": "Mozilla/5.0", "Accept": "application/json"}


class FplSource:
    source_id = "fpl"
    scope = "ci"
    supported_modes = ("daily", "backfill")

    def __init__(self, http_get: HttpGetter | None = None) -> None:
        self._http = http_get or default_http_get

    def plan(self, *, mode: str, paths: RuntimePaths, season_label: str = "2026_2027") -> dict[str, Any]:
        items = (
            {"name": "bootstrap", "url": BOOTSTRAP_URL,
             "target": str(paths.current_raw_dir / "fpl_bootstrap_latest.json"),
             "auto_download_policy": "single_file_overwrite"},
            {"name": "fixtures", "url": FIXTURES_URL,
             "target": str(paths.current_raw_dir / "fpl_fixtures_latest.json"),
             "auto_download_policy": "single_file_overwrite"},
        )
        return CapturePlan(self.source_id, self.scope, mode, season_label, items,
                           notes="FPL upcoming fixtures + player element ids.").to_dict()

    def execute(self, *, mode: str, paths: RuntimePaths, season_label: str = "2026_2027",
                sync_hf: bool = False, worker_id: int | None = None, capture_id: str | None = None) -> Any:
        builder = CaptureBuilder(source=self.source_id, scope=self.scope, mode=mode,
                                 data_dir=paths.data_dir, capture_work_dir=paths.capture_work_dir,
                                 worker_id=worker_id)
        current_dir = paths.current_raw_dir
        raw_fpl = paths.raw_dir / "fpl_api"
        current_dir.mkdir(parents=True, exist_ok=True)
        raw_fpl.mkdir(parents=True, exist_ok=True)
        log_progress(
            self.source_id,
            "Mode",
            f"Du lieu file don (bootstrap & fixtures) -> uu tien tai moi & ghi de HF. Tam tai: {current_dir}",
        )
        feeds = (
            ("fpl_bootstrap_latest.json", BOOTSTRAP_URL),
            ("fpl_fixtures_latest.json", FIXTURES_URL),
        )
        failed_feeds: list[str] = []
        for idx, (name, url) in enumerate(feeds, 1):
            log_progress(self.source_id, f"Crawl {idx}/{len(feeds)}", f"Dang tai {name} tu {url}...")
            try:
                acquire(HOST)
                content = self._http(url, headers=HEADERS, timeout=30)
            except Exception as exc:  # noqa: BLE001
                failed_feeds.append(f"{name}:{type(exc).__name__}")
                log_progress(self.source_id, f"Crawl {idx}/{len(feeds)}", f"Loi tai {name}: {exc}")
                continue
            if not content:
                failed_feeds.append(f"{name}:empty")
                log_progress(self.source_id, f"Crawl {idx}/{len(feeds)}", f"Canh bao: {name} tra ve rong.")
                continue
            try:
                parsed = json.loads(content.decode("utf-8"))
            except Exception:
                failed_feeds.append(f"{name}:invalid_json")
                log_progress(self.source_id, f"Crawl {idx}/{len(feeds)}", f"Canh bao: {name} khong phai JSON hop le.")
                continue
            if name == "fpl_bootstrap_latest.json":
                valid_payload = (
                    isinstance(parsed, dict)
                    and isinstance(parsed.get("elements"), list) and len(parsed["elements"]) > 0
                    and isinstance(parsed.get("teams"), list) and len(parsed["teams"]) > 0
                )
            else:
                valid_payload = isinstance(parsed, list) and len(parsed) > 0
            if not valid_payload:
                failed_feeds.append(f"{name}:empty_payload")
                log_progress(self.source_id, f"Crawl {idx}/{len(feeds)}", f"Canh bao: {name} thieu du lieu (tranh ghi de file rong len HF).")
                continue
            dest = current_dir / name
            tmp = dest.with_suffix(".json.tmp")
            tmp.write_bytes(content)
            tmp.replace(dest)
            builder.add_file(dest, "api_json", hf_path=f"2026_2027_new/{name}",
                             source_record_id=f"fpl:{name}", artifact_version="1")
            mirror = raw_fpl / name
            mirror.write_bytes(content)
            builder.add_file(mirror, "api_json", hf_path=f"raw_data/fpl_api/{name}",
                             source_record_id=f"fpl:{name}:mirror", artifact_version="1")
            detail = (
                f"{len(parsed.get('elements', []))} players, {len(parsed.get('teams', []))} teams"
                if isinstance(parsed, dict)
                else f"{len(parsed)} fixtures"
            )
            log_progress(self.source_id, f"Crawl {idx}/{len(feeds)}", f"Da luu tam {dest} ({detail}, {len(content) / 1024:.1f} KB)")
        if failed_feeds:
            return builder.build(
                capture_id=capture_id or f"fpl_{mode}", completed=False,
                blocked_reason=f"fpl failed {len(failed_feeds)}/{len(feeds)} feed(s): {failed_feeds}",
            )
        if not builder.artifacts:
            return builder.build(
                capture_id=capture_id or f"fpl_{mode}", completed=False,
                blocked_reason="fpl: no valid bootstrap/fixtures payloads received",
            )
        return builder.build(capture_id=capture_id or f"fpl_{mode}")
