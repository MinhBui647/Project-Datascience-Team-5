"""Standalone one-shot historical raw crawler covering all 7 legacy raw_data/ sources.

Design rules:
- Completely independent from ``daily`` (no shared adapters, rate limiters, or dispatcher).
- Preserves raw formats only (no Silver/feature tables).
- Saves locally by default; pass ``--sync`` when an explicit ``raw_data/`` upload to
  Hugging Face is desired (disabled by default so existing HF archives are not re-uploaded
  unless requested).
- Static one-shot execution: writes ``history_once_completed.json`` on completion and
  skips automatic re-execution on subsequent calls unless ``--force`` is explicitly passed.

The 7 historical sources:
1. ``football_data``  : 2000/01..2025/26 E0.csv -> ``raw_data/football_data_co_uk/`` [ACTIVE]
2. ``understat``      : 2014/15..2025/26 API + vaastav mirror -> ``raw_data/understat/`` [DEAD API]
3. ``sofascore``      : 2010/11..2025/26 match engine archive -> ``raw_data/sofascore/`` [DEAD HTTP / BROWSER ONLY]
4. ``fpl_api``        : 2016/17..2025/26 vaastav historical CSVs -> ``raw_data/fpl_api/`` [ACTIVE]
5. ``open_meteo``     : 2021..2026 stadium hourly archive -> ``raw_data/open_meteo/stadiums/`` [ACTIVE]
6. ``transfermarkt``  : 9 R2 open dump .csv.gz tables -> ``raw_data/transfermarkt/`` [FROZEN ~06/2026]
7. ``fbref``          : 2017/18..2024/25 StatsBomb/worldfootballR mirror -> ``raw_data/fbref/`` [DEAD HTTP / STATIC ARCHIVE]

Usage:
    python -m crawlers.history --status
    python -m crawlers.history
    python -m crawlers.history --sources football_data,fpl_api --start 2020 --end 2025
    python -m crawlers.history --sync --force
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import requests

from .config import (
    DEFAULT_HF_REPO_ID,
    DEFAULT_STADIUM_COORDS,
    HEADERS,
    HISTORY_DONE_MARKER,
    HISTORY_LOG_FILE,
    HISTORY_RAW_DIR,
    HISTORY_REFERENCE_DIR,
    LEGACY_SOURCE_STATUS,
    resolve_hf_token,
)

FIRST_SEASON = 2000
LAST_HISTORICAL_SEASON = 2025  # 2025/26; 2026/27 belongs to the separate daily crawler.
OPEN_DUMP_BASE = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/{name}.csv.gz"
OPEN_DUMP_TABLES = (
    "clubs",
    "players",
    "player_valuations",
    "transfers",
    "games",
    "game_events",
    "game_lineups",
    "appearances",
    "club_games",
)
VAASTAV_BASE = "https://raw.githubusercontent.com/vaastav/Fantasy-Premier-League/master/data/{season_dir}/{rel}"
OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
OPEN_METEO_HOURLY = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,wind_speed_10m,weather_code"
MIN_CACHED_BYTES = 100


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log(msg: str) -> None:
    line = f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {msg}"
    try:
        print(line, flush=True)
    except UnicodeEncodeError:
        print(line.encode("ascii", errors="replace").decode("ascii"), flush=True)
    try:
        HISTORY_LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(HISTORY_LOG_FILE, "a", encoding="utf-8") as handle:
            handle.write(line + "\n")
    except Exception:
        pass


def _season_code(year: int) -> str:
    return f"{year % 100:02d}{(year + 1) % 100:02d}"


def _season_tag(year: int) -> str:
    return f"{year}_{year + 1}"


def _vaastav_dir(year: int) -> str:
    return f"{year}-{str(year + 1)[-2:]}"


def _looks_like_html(body: bytes) -> bool:
    return not body or body[:200].lstrip().lower().startswith((b"<!doctype", b"<html"))


def _http_get(url: str, *, headers: dict[str, str] | None = None, timeout: int = 30) -> bytes:
    resp = requests.get(url, headers=headers or HEADERS, timeout=timeout)
    resp.raise_for_status()
    return resp.content


def _download_file(
    url: str,
    dest: Path,
    *,
    http_get: Callable[..., bytes],
    headers: dict[str, str] = HEADERS,
    timeout: int = 30,
    force: bool = False,
    sleep_s: float = 0.0,
    label: str,
    validate: Callable[[bytes], bytes | None] | None = None,
) -> str:
    """Fetch ``url`` into ``dest`` unless cached; returns 'skipped', 'saved', or 'failed'."""
    if dest.exists() and dest.stat().st_size > MIN_CACHED_BYTES and not force:
        return "skipped"
    outcome = "failed"
    try:
        body = http_get(url, headers=headers, timeout=timeout)
        payload = validate(body) if validate is not None else body
        if payload is None:
            _log(f"{label}: phan hoi khong hop le, bo qua.")
        else:
            dest.write_bytes(payload)
            size_label = (
                f"{len(payload) / (1024 * 1024):.2f} MB"
                if len(payload) >= 512 * 1024
                else f"{len(payload) / 1024:.1f} KB"
            )
            _log(f"{label} -> {dest} ({size_label})")
            outcome = "saved"
    except Exception as exc:  # noqa: BLE001
        _log(f"{label}: loi {type(exc).__name__}: {exc}")
    if sleep_s > 0:
        time.sleep(sleep_s)
    return outcome


def _validate_csv_bytes(body: bytes) -> bytes | None:
    return None if _looks_like_html(body) else body


def _validate_non_empty(body: bytes) -> bytes | None:
    return body if body else None


def _validate_hourly_json(body: bytes) -> bytes | None:
    parsed = json.loads(body.decode("utf-8"))
    return body if (parsed.get("hourly") or {}).get("time") else None


def _validate_xg_json(body: bytes) -> bytes | None:
    raw = gzip.decompress(body) if body[:2] == b"\x1f\x8b" else body
    text = raw.decode("utf-8", errors="replace").strip()
    if not text.startswith(("{", "[")):
        return None
    json.loads(text)
    return text.encode("utf-8")


def _count_outcomes(outcomes: list[str], status: str) -> dict[str, Any]:
    return {
        "status": status,
        "saved": sum(1 for item in outcomes if item == "saved"),
        "skipped": sum(1 for item in outcomes if item == "skipped"),
        "failed": sum(1 for item in outcomes if item == "failed"),
    }


def _run_csv_seasons(
    start: int,
    end: int,
    *,
    raw_dir: Path,
    http_get: Callable[..., bytes],
    force: bool,
) -> dict[str, Any]:
    out_dir = raw_dir / "football_data_co_uk"
    out_dir.mkdir(parents=True, exist_ok=True)
    outcomes: list[str] = []
    for year in range(start, end + 1):
        code = _season_code(year)
        outcomes.append(
            _download_file(
                f"https://www.football-data.co.uk/mmz4281/{code}/E0.csv",
                out_dir / f"football_data_raw_{code}.csv",
                http_get=http_get,
                timeout=30,
                force=force,
                sleep_s=0.2,
                label=f"[football_data] {code}",
                validate=_validate_csv_bytes,
            )
        )
    return _count_outcomes(outcomes, LEGACY_SOURCE_STATUS["football_data"])


def _run_json_seasons(
    start: int,
    end: int,
    *,
    raw_dir: Path,
    http_get: Callable[..., bytes],
    force: bool,
) -> dict[str, Any]:
    # Legacy xG API (dead due to HTML bot-challenge) + open vaastav mirror (2021..2024).
    out_dir = raw_dir / "understat"
    out_dir.mkdir(parents=True, exist_ok=True)
    outcomes: list[str] = []
    for year in range(max(start, 2014), end + 1):
        tag = _season_tag(year)
        headers = {
            **HEADERS,
            "X-Requested-With": "XMLHttpRequest",
            "Referer": f"https://understat.com/league/EPL/{year}",
        }
        outcomes.append(
            _download_file(
                f"https://understat.com/getLeagueData/EPL/{year}",
                out_dir / f"understat_raw_{tag}.json",
                http_get=http_get,
                headers=headers,
                timeout=30,
                force=force,
                sleep_s=0.2,
                label=f"[understat] {tag} [DEAD/BOT-CHALLENGE check]",
                validate=_validate_xg_json,
            )
        )
        if 2021 <= year <= 2024:
            outcomes.append(
                _download_file(
                    VAASTAV_BASE.format(season_dir=_vaastav_dir(year), rel="understat/understat_player.csv"),
                    out_dir / f"vaastav_understat_player_{tag}.csv",
                    http_get=http_get,
                    timeout=30,
                    force=force,
                    label=f"[understat] {tag} vaastav mirror",
                    validate=_validate_csv_bytes,
                )
            )
    return _count_outcomes(outcomes, LEGACY_SOURCE_STATUS["understat"])


def _run_fpl_open_seasons(
    start: int,
    end: int,
    *,
    raw_dir: Path,
    http_get: Callable[..., bytes],
    force: bool,
) -> dict[str, Any]:
    out_dir = raw_dir / "fpl_api"
    out_dir.mkdir(parents=True, exist_ok=True)
    outcomes: list[str] = []
    for year in range(max(start, 2016), end + 1):
        tag = _season_tag(year)
        v_dir = _vaastav_dir(year)
        specs = [
            ("cleaned_players.csv", f"fpl_cleaned_players_{tag}.csv"),
            ("gws/merged_gw.csv", f"fpl_merged_gw_{tag}.csv"),
        ]
        if year >= 2018:
            specs.append(("fixtures.csv", f"fpl_fixtures_{tag}.csv"))
        if year >= 2021:
            specs.append(("teams.csv", f"fpl_teams_{tag}.csv"))
        for rel, local_name in specs:
            outcomes.append(
                _download_file(
                    VAASTAV_BASE.format(season_dir=v_dir, rel=rel),
                    out_dir / local_name,
                    http_get=http_get,
                    timeout=45,
                    force=force,
                    sleep_s=0.15,
                    label=f"[fpl_api] {local_name}",
                    validate=_validate_csv_bytes,
                )
            )
    return _count_outcomes(outcomes, LEGACY_SOURCE_STATUS["fpl_api"])


def _load_stadium_coords(reference_dir: Path = HISTORY_REFERENCE_DIR) -> dict[str, tuple[float, float]]:
    coords = dict(DEFAULT_STADIUM_COORDS)
    clubs_csv = reference_dir / "clubs.csv"
    if clubs_csv.is_file():
        try:
            with open(clubs_csv, "r", encoding="utf-8-sig", newline="") as handle:
                for row in csv.DictReader(handle):
                    name = (row.get("stadium_name") or "").strip()
                    lat = (row.get("latitude") or "").strip()
                    lon = (row.get("longitude") or "").strip()
                    if name and lat and lon:
                        coords[name] = (float(lat), float(lon))
        except Exception:
            pass
    return coords


def _run_stadium_weather_archive(
    start: int,
    end: int,
    *,
    raw_dir: Path,
    http_get: Callable[..., bytes],
    force: bool,
) -> dict[str, Any]:
    if end < 2021:
        _log("[open_meteo] Khoang mua truoc 2021, bo qua weather archive.")
        return {"status": LEGACY_SOURCE_STATUS["open_meteo"], "saved": 0, "skipped": 0, "failed": 0}
    out_dir = raw_dir / "open_meteo" / "stadiums"
    out_dir.mkdir(parents=True, exist_ok=True)
    start_date = f"{max(start, 2021)}-08-01"
    end_date = f"{min(end + 1, 2026)}-05-31"
    outcomes: list[str] = []
    for stadium, (lat, lon) in sorted(_load_stadium_coords().items()):
        slug = re.sub(r"[^A-Za-z0-9]+", "_", stadium).strip("_")
        url = (
            f"{OPEN_METEO_ARCHIVE_URL}?latitude={lat:.4f}&longitude={lon:.4f}"
            f"&start_date={start_date}&end_date={end_date}&hourly={OPEN_METEO_HOURLY}&timezone=Europe%2FLondon"
        )
        outcomes.append(
            _download_file(
                url,
                out_dir / f"{slug}.json",
                http_get=http_get,
                timeout=30,
                force=force,
                sleep_s=0.25,
                label=f"[open_meteo] {stadium}",
                validate=_validate_hourly_json,
            )
        )
    return _count_outcomes(outcomes, LEGACY_SOURCE_STATUS["open_meteo"])


def _run_gzip_archives(
    start: int,
    end: int,
    *,
    raw_dir: Path,
    http_get: Callable[..., bytes],
    force: bool,
) -> dict[str, Any]:
    # Frozen R2 open dump (9 tables); live site uses CAPTCHA.
    del start, end
    out_dir = raw_dir / "transfermarkt"
    out_dir.mkdir(parents=True, exist_ok=True)
    outcomes = [
        _download_file(
            OPEN_DUMP_BASE.format(name=name),
            out_dir / f"tfm_{name}_full.csv.gz",
            http_get=http_get,
            timeout=120,
            force=force,
            label=f"[transfermarkt] {name}",
            validate=_validate_non_empty,
        )
        for name in OPEN_DUMP_TABLES
    ]
    return _count_outcomes(outcomes, LEGACY_SOURCE_STATUS["transfermarkt"])


def _make_static_notice_runner(
    source_id: str,
    rel_cache_dir: Path,
    glob_pattern: str,
    note: str,
) -> Callable[..., dict[str, Any]]:
    def _runner(*_: Any, raw_dir: Path, **__: Any) -> dict[str, Any]:
        cache_dir = raw_dir / rel_cache_dir
        existing = len(list(cache_dir.glob(glob_pattern))) if cache_dir.exists() else 0
        _log(f"[{source_id}] {note} (local={existing} file).")
        return {"status": LEGACY_SOURCE_STATUS[source_id], "saved": 0, "skipped": existing, "failed": 0}

    return _runner


_SOURCE_RUNNERS: dict[str, Callable[..., dict[str, Any]]] = {
    "football_data": _run_csv_seasons,
    "understat": _run_json_seasons,
    "sofascore": _make_static_notice_runner(
        "sofascore",
        Path("sofascore") / "cache_matches",
        "*.json",
        "[DEAD_HTTP / PRIVATE_BROWSER_ONLY] Bo qua trong static history HTTP",
    ),
    "fpl_api": _run_fpl_open_seasons,
    "open_meteo": _run_stadium_weather_archive,
    "transfermarkt": _run_gzip_archives,
    "fbref": _make_static_notice_runner(
        "fbref",
        Path("fbref"),
        "*.csv",
        "[DEAD / EXTERNAL_MIRROR] Khong co HTTP crawler truc tiep; da luu tru san tren HF",
    ),
}


def sync_raw_to_hf(
    raw_dir: Path = HISTORY_RAW_DIR,
    *,
    repo_id: str = DEFAULT_HF_REPO_ID,
    token: str | None = None,
    api_factory: Callable[[str], Any] | None = None,
) -> dict[str, Any]:
    """Upload historical ``raw_dir`` under ``raw_data/`` to Hugging Face Dataset storage."""
    if not raw_dir.exists():
        raise FileNotFoundError(f"historical raw directory does not exist: {raw_dir}")
    resolved_token = resolve_hf_token(token)
    if not resolved_token:
        raise RuntimeError("HF_TOKEN / local token is required when --sync is enabled.")
    if api_factory is None:
        from huggingface_hub import HfApi

        api = HfApi(token=resolved_token)
    else:
        api = api_factory(resolved_token)

    commit_info = api.upload_folder(
        folder_path=str(raw_dir),
        path_in_repo="raw_data",
        repo_id=repo_id,
        repo_type="dataset",
        ignore_patterns=["*/cache_matches/*", "*/matches/*", "*.log"],
        commit_message=f"Sync raw_data (history) - {_utc_now()}",
    )
    _log(f"[history] Da upload raw_data -> {repo_id} ({commit_info})")
    return {
        "enabled": True,
        "uploaded": True,
        "repo_id": repo_id,
        "path_in_repo": "raw_data",
        "commit": str(commit_info),
    }


def run_history_once(
    *,
    sources: tuple[str, ...] = tuple(_SOURCE_RUNNERS),
    start: int = FIRST_SEASON,
    end: int = LAST_HISTORICAL_SEASON,
    force: bool = False,
    sync: bool = False,
    raw_dir: Path = HISTORY_RAW_DIR,
    marker_path: Path = HISTORY_DONE_MARKER,
    http_get: Callable[..., bytes] = _http_get,
    hf_repo_id: str = DEFAULT_HF_REPO_ID,
    hf_token: str | None = None,
    hf_api_factory: Callable[[str], Any] | None = None,
) -> dict[str, Any]:
    """Execute static one-shot historical crawl across all 7 legacy sources (optional HF sync)."""
    if start > end:
        raise ValueError(f"start year ({start}) must be <= end year ({end})")
    if marker_path.exists() and not force:
        existing = json.loads(marker_path.read_text(encoding="utf-8"))
        _log(
            f"[history] Da chay 1 lan truoc do luc {existing.get('completed_at_utc')} "
            f"(marker={marker_path}). Bo qua khong chay lai."
        )
        return {"already_completed": True, "marker": existing}

    sync_label = f"ENABLED (repo={hf_repo_id})" if sync else "SKIPPED (local only; pass --sync to upload)"
    _log("=" * 72)
    _log(
        f"[history] Static One-Shot Crawl (7 nguon) | sources={list(sources)} "
        f"| seasons={start}..{end} | HF sync={sync_label}"
    )
    _log(f"[history] Luu local tai: {raw_dir}")
    for sid in sources:
        _log(f"  - {sid:14s}: {LEGACY_SOURCE_STATUS.get(sid, 'UNKNOWN')}")
    _log("=" * 72)

    results = {
        sid: _SOURCE_RUNNERS[sid](start, end, raw_dir=raw_dir, http_get=http_get, force=force)
        for sid in sources
    }
    hf_sync = (
        sync_raw_to_hf(raw_dir, repo_id=hf_repo_id, token=hf_token, api_factory=hf_api_factory)
        if sync
        else {"enabled": False, "uploaded": False, "reason": "not_requested"}
    )

    receipt = {
        "mode": "static_history_one_shot",
        "completed_at_utc": _utc_now(),
        "start_year": start,
        "end_year": end,
        "hf_sync": hf_sync,
        "raw_dir": str(raw_dir),
        "results": results,
    }
    marker_path.parent.mkdir(parents=True, exist_ok=True)
    marker_path.write_text(json.dumps(receipt, ensure_ascii=False, indent=2), encoding="utf-8")
    _log(f"[history] Hoan tat 1 lan duy nhat. Marker da ghi tai: {marker_path}")
    return {"already_completed": False, "marker": receipt}


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--sources",
        default="all",
        help="comma-separated subset of football_data,understat,sofascore,fpl_api,open_meteo,transfermarkt,fbref or 'all'",
    )
    ap.add_argument("--start", type=int, default=FIRST_SEASON)
    ap.add_argument("--end", type=int, default=LAST_HISTORICAL_SEASON)
    ap.add_argument("--force", action="store_true", help="bypass one-shot marker and overwrite existing files")
    ap.add_argument(
        "--sync",
        action="store_true",
        help="upload local raw_data/ to Hugging Face after crawling (disabled by default)",
    )
    ap.add_argument("--status", action="store_true", help="show all 7 legacy source statuses and marker without crawling")
    args = ap.parse_args(argv)

    if args.status:
        payload = {
            "sources": LEGACY_SOURCE_STATUS,
            "marker_path": str(HISTORY_DONE_MARKER),
            "completed": HISTORY_DONE_MARKER.exists(),
            "marker": json.loads(HISTORY_DONE_MARKER.read_text(encoding="utf-8")) if HISTORY_DONE_MARKER.exists() else None,
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    if args.sources == "all":
        selected = tuple(_SOURCE_RUNNERS)
    else:
        selected = tuple(s.strip() for s in args.sources.split(",") if s.strip())
        bad = [s for s in selected if s not in _SOURCE_RUNNERS]
        if bad:
            ap.error(f"unknown source(s): {bad}; expected {list(_SOURCE_RUNNERS)}")

    out = run_history_once(sources=selected, start=args.start, end=args.end, force=args.force, sync=args.sync)
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
