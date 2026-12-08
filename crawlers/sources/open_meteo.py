"""Open-Meteo CI source adapter: kickoff weather per EPL venue (HTTP only).

A single implementation replaces the daily ``update_open_meteo`` and the ad-hoc
``weather_ext.fetch_weather`` helper. The plan step is zero-network: it only reads
the local Football-Data snapshot plus the existing cache and reports the missing
``key`` values. Execution hits the archive endpoint first and falls back to the
forecast endpoint for very recent matches, exactly like the legacy flow.
"""

from __future__ import annotations

import csv
import datetime as _dt
import json
from pathlib import Path
from typing import Any, Callable

from crawlers.sources.base import (
    CaptureBuilder,
    CapturePlan,
    HttpGetter,
    default_http_get,
    log_progress,
    read_json,
    write_json_atomic,
)
from crawlers.sources.budget import acquire
from crawlers.paths import RuntimePaths

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
HOST = "archive-api.open-meteo.com"
HOURLY_VARS = "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,weather_code"
HEADERS = {"User-Agent": "Mozilla/5.0", "Accept": "application/json"}

# Fallback venue coordinates keyed by the Football-Data ``HomeTeam`` label. The
# reference ``club_mapping.csv`` (lat/long columns) overrides these when present.
DEFAULT_VENUE_COORDS: dict[str, tuple[float, float]] = {
    "Arsenal": (51.5549, -0.1084),
    "Aston Villa": (52.5091, -1.8848),
    "Bournemouth": (50.7352, -1.8383),
    "Brentford": (51.4908, -0.2887),
    "Brighton": (50.8616, -0.0837),
    "Burnley": (53.7890, -2.2302),
    "Chelsea": (51.4816, -0.1909),
    "Coventry": (52.4481, -1.4955),
    "Crystal Palace": (51.3983, -0.0855),
    "Everton": (53.4389, -2.9664),
    "Fulham": (51.4749, -0.2217),
    "Hull": (53.7461, -0.3678),
    "Ipswich": (52.0553, 1.1448),
    "Leeds": (53.7778, -1.5722),
    "Leicester": (52.6203, -1.1422),
    "Liverpool": (53.4308, -2.9608),
    "Luton": (51.8841, -0.4316),
    "Man City": (53.4831, -2.2004),
    "Man United": (53.4631, -2.2913),
    "Newcastle": (54.9756, -1.6217),
    "Norwich": (52.6221, 1.3090),
    "Nott'm Forest": (52.9400, -1.1328),
    "Sheffield United": (53.3703, -1.4709),
    "Southampton": (50.9058, -1.3911),
    "Sunderland": (54.9144, -1.3883),
    "Tottenham": (51.6042, -0.0662),
    "Watford": (51.6498, -0.4015),
    "West Ham": (51.5387, -0.0166),
    "Wolves": (52.5902, -2.1304),
}


def _season_parts(season_label: str) -> tuple[str, str]:
    """"2026_2027" -> ("2627", "2026_2027")."""
    start = int(str(season_label).replace("-", "_").split("_")[0])
    return f"{start % 100:02d}{(start + 1) % 100:02d}", f"{start}_{start + 1}"


def _weather_key(lat: float, lon: float, date_iso: str, hour: int) -> str:
    return f"{lat:.2f}_{lon:.2f}_{date_iso}_{hour:02d}"


def _read_coords(path: Path, key_field: str) -> dict[str, tuple[float, float]]:
    out: dict[str, tuple[float, float]] = {}
    if not path.exists():
        return out
    try:
        with open(path, "r", encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                key = (row.get(key_field) or "").strip()
                lat = (row.get("latitude") or "").strip()
                lon = (row.get("longitude") or "").strip()
                if not key or not lat or not lon:
                    continue
                try:
                    out[key] = (float(lat), float(lon))
                except ValueError:
                    continue
    except Exception:
        return out
    return out


def _load_venue_coords(paths: RuntimePaths) -> dict[str, tuple[float, float]]:
    """Football-Data team label -> (lat, lon), preferring real reference data."""
    ref = Path(paths.reference_dir)
    by_name = _read_coords(ref / "club_mapping.csv", "name_football_data")
    by_club = _read_coords(ref / "clubs.csv", "club_id")
    mapping = ref / "club_mapping.csv"
    if mapping.exists():
        try:
            with open(mapping, "r", encoding="utf-8-sig", newline="") as handle:
                for row in csv.DictReader(handle):
                    name = (row.get("name_football_data") or row.get("name_standard") or "").strip()
                    club_id = (row.get("club_id") or "").strip()
                    if name and name not in by_name and club_id in by_club:
                        by_name[name] = by_club[club_id]
        except Exception:
            pass
    coords = dict(DEFAULT_VENUE_COORDS)
    coords.update(by_name)
    return coords


def _parse_date(raw: str) -> str | None:
    raw = (raw or "").strip()
    if not raw:
        return None
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d/%m/%y"):
        try:
            return _dt.datetime.strptime(raw, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def _missing_keys(paths: RuntimePaths, season_label: str) -> tuple[dict[str, Any], dict[tuple[float, float], list[tuple[str, str, int]]]]:
    """Return (existing_cache, needed_by_coord) without any network access."""
    code, tag = _season_parts(season_label)
    cache_path = Path(paths.current_raw_dir) / f"weather_cache_{tag}.json"
    cache: dict[str, Any] = {}
    if cache_path.exists():
        try:
            cache = json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    fd_file = Path(paths.current_raw_dir) / f"football_data_raw_{code}.csv"
    needed: dict[tuple[float, float], list[tuple[str, str, int]]] = {}
    if not fd_file.exists():
        return cache, needed

    coords = _load_venue_coords(paths)
    with open(fd_file, "r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            team = (row.get("HomeTeam") or "").strip()
            date_iso = _parse_date(row.get("Date") or "")
            venue = coords.get(team)
            if not venue or not date_iso:
                continue
            time_raw = (row.get("Time") or "15:00").strip()
            hour = 15
            if ":" in time_raw:
                try:
                    parsed_hour = int(time_raw.split(":")[0])
                    if 0 <= parsed_hour <= 23:
                        hour = parsed_hour
                except ValueError:
                    hour = 15
            key = _weather_key(venue[0], venue[1], date_iso, hour)
            if key not in cache:
                needed.setdefault(venue, []).append((key, date_iso, hour))
    return cache, needed


class OpenMeteoSource:
    source_id = "open_meteo"
    scope = "ci"
    supported_modes = ("daily", "backfill")

    def __init__(
        self,
        http_get: HttpGetter | None = None,
        hf_lister: Callable[[str], dict[str, int]] | None = None,
        hf_downloader: Callable[[str, Path], Path | None] | None = None,
    ) -> None:
        self._http = http_get or default_http_get
        if hf_lister is not None:
            self._hf_lister = hf_lister
        else:
            def _default_lister(prefix: str) -> dict[str, int]:
                from crawlers.hf_gateway import list_hf_files
                return list_hf_files(prefix)
            self._hf_lister = _default_lister
        if hf_downloader is not None:
            self._hf_downloader = hf_downloader
        else:
            def _default_downloader(hf_path: str, dest: Path) -> Path | None:
                from crawlers.hf_gateway import download_hf_file
                return download_hf_file(hf_path, dest)
            self._hf_downloader = _default_downloader

    # ---- plan ----
    def plan(self, *, mode: str, paths: RuntimePaths, season_label: str = "2026_2027") -> dict[str, Any]:
        _, tag = _season_parts(season_label)
        cache, needed = _missing_keys(paths, season_label)
        items = []
        for (lat, lon), entries in needed.items():
            for key, date_iso, hour in entries:
                items.append({
                    "key": key, "lat": lat, "lon": lon, "date": date_iso, "hour": hour,
                    "archive_url": ARCHIVE_URL, "forecast_url": FORECAST_URL,
                })
        return CapturePlan(
            self.source_id, self.scope, mode, season_label, tuple(items),
            notes=f"cache_entries={len(cache)} missing={len(items)} target=weather_cache_{tag}.json",
        ).to_dict()

    # ---- execute ----
    @staticmethod
    def _hourly_lookup(payload: dict[str, Any]) -> dict[str, dict[str, Any]]:
        hourly = payload.get("hourly") or {}
        times = hourly.get("time") or []

        def at(key: str, idx: int, default: Any) -> Any:
            series = hourly.get(key)
            if not isinstance(series, list) or idx >= len(series):
                return default
            return series[idx]

        lookup: dict[str, dict[str, Any]] = {}
        for idx, ts in enumerate(times):
            temp = at("temperature_2m", idx, None)
            if temp is None:
                continue
            lookup[ts] = {
                "temp": temp,
                "humidity": at("relative_humidity_2m", idx, None),
                "precipitation": at("precipitation", idx, 0.0),
                "wind": at("wind_speed_10m", idx, None),
                "weather_code": at("weather_code", idx, 0),
            }
        return lookup

    def execute(self, *, mode: str, paths: RuntimePaths, season_label: str = "2026_2027",
                sync_hf: bool = False, worker_id: int | None = None, capture_id: str | None = None) -> Any:
        code, tag = _season_parts(season_label)
        builder = CaptureBuilder(source=self.source_id, scope=self.scope, mode=mode,
                                 data_dir=paths.data_dir, capture_work_dir=paths.capture_work_dir,
                                 worker_id=worker_id)
        cache_path = Path(paths.current_raw_dir) / f"weather_cache_{tag}.json"
        fd_file = Path(paths.current_raw_dir) / f"football_data_raw_{code}.csv"
        hf_has_cache = False
        hf_cache_size = 0
        hf_cache_key = f"2026_2027_new/weather_cache_{tag}.json"

        if sync_hf:
            log_progress(self.source_id, "Check HF", f"Dang kiem tra 2026_2027_new/weather_cache_{tag}.json tren Hugging Face...")
            hf_files = self._hf_lister("2026_2027_new")
            hf_fd_key = f"2026_2027_new/football_data_raw_{code}.csv"
            hf_cache_size = int(hf_files.get(hf_cache_key, 0) or 0)
            hf_has_cache = hf_cache_size > 0
            if hf_has_cache and not cache_path.exists():
                downloaded_cache = self._hf_downloader(hf_cache_key, cache_path)
                if downloaded_cache:
                    log_progress(self.source_id, "Check HF", f"Da tai cache hien co tu HF ve local: {cache_path}")
            elif hf_has_cache and cache_path.exists() and hf_cache_size > cache_path.stat().st_size:
                remote_tmp = cache_path.with_suffix(".hf_tmp.json")
                try:
                    downloaded_cache = self._hf_downloader(hf_cache_key, remote_tmp)
                    if downloaded_cache and remote_tmp.is_file():
                        local_data = read_json(cache_path) or {}
                        remote_data = read_json(remote_tmp) or {}
                        if isinstance(remote_data, dict) and isinstance(local_data, dict):
                            merged = {**remote_data, **local_data}
                            if len(merged) > len(local_data):
                                write_json_atomic(cache_path, merged)
                                log_progress(self.source_id, "Check HF", f"Da gop them {len(merged) - len(local_data)} diem thoi tiet tu HF vao local.")
                finally:
                    remote_tmp.unlink(missing_ok=True)
            if not fd_file.exists() and hf_files.get(hf_fd_key, 0) > 0:
                downloaded_fd = self._hf_downloader(hf_fd_key, fd_file)
                if downloaded_fd:
                    log_progress(self.source_id, "Check HF", f"Da tai football_data_raw_{code}.csv tu HF de doi chieu thoi tiet.")

        cache, needed = _missing_keys(paths, season_label)
        missing_count = sum(len(entries) for entries in needed.values())
        log_progress(
            self.source_id,
            "Compare",
            f"Cache hien co={len(cache)} diem | Thieu theo lich dau={missing_count} diem ({len(needed)} san)",
        )

        if not needed and not cache_path.exists():
            return builder.build(
                capture_id=capture_id or f"open_meteo_{mode}", completed=False,
                blocked_reason=f"no weather cache and no Football-Data snapshot for {code}",
            )

        local_bigger_than_hf = cache_path.exists() and cache_path.stat().st_size > hf_cache_size
        if not needed and cache_path.exists() and (not sync_hf or (hf_has_cache and not local_bigger_than_hf)):
            log_progress(self.source_id, "Skip", f"HF weather cache da du {len(cache)} diem (0 thieu). Bo qua crawl & upload.")
            return builder.build(capture_id=capture_id or f"open_meteo_{mode}", up_to_date=True)

        added = 0
        total_venues = len(needed)
        for idx, ((lat, lon), entries) in enumerate(needed.items(), 1):
            d_min = min(e[1] for e in entries)
            d_max = max(e[1] for e in entries)
            log_progress(
                self.source_id,
                f"Crawl {idx}/{total_venues}",
                f"San ({lat:.2f}, {lon:.2f}): {len(entries)} tran ({d_min}..{d_max})...",
            )
            archive_url = (
                f"{ARCHIVE_URL}?latitude={lat:.2f}&longitude={lon:.2f}&start_date={d_min}&end_date={d_max}"
                f"&hourly={HOURLY_VARS}&timezone=Europe%2FLondon"
            )
            forecast_url = (
                f"{FORECAST_URL}?latitude={lat:.2f}&longitude={lon:.2f}&past_days=10&forecast_days=1"
                f"&hourly={HOURLY_VARS}&timezone=Europe%2FLondon"
            )
            lookup: dict[str, dict[str, Any]] = {}
            try:
                acquire(HOST)
                payload = json.loads(self._http(archive_url, headers=HEADERS, timeout=15).decode("utf-8"))
                lookup.update(self._hourly_lookup(payload))
            except Exception:
                pass
            still_missing = any(f"{date_iso}T{hour:02d}:00" not in lookup for _, date_iso, hour in entries)
            if still_missing:
                try:
                    acquire(HOST)
                    payload = json.loads(self._http(forecast_url, headers=HEADERS, timeout=15).decode("utf-8"))
                    for ts, vals in self._hourly_lookup(payload).items():
                        lookup.setdefault(ts, vals)
                except Exception:
                    pass
            for key, date_iso, hour in entries:
                ts_key = f"{date_iso}T{hour:02d}:00"
                if ts_key in lookup:
                    cache[key] = lookup[ts_key]
                    added += 1

        if missing_count > 0 and added == 0:
            return builder.build(
                capture_id=capture_id or f"open_meteo_{mode}", completed=False,
                blocked_reason=f"Open-Meteo failed to fetch {missing_count} missing weather key(s) for {code}",
            )
        if missing_count == 0 and not cache_path.exists():
            return builder.build(
                capture_id=capture_id or f"open_meteo_{mode}", completed=False,
                blocked_reason=f"Open-Meteo missing weather cache file for {code}",
            )

        cache_path.parent.mkdir(parents=True, exist_ok=True)
        write_json_atomic(cache_path, cache)
        log_progress(
            self.source_id,
            "Save Temp",
            f"Da cap nhat +{added}/{missing_count} diem thoi tiet (tong {len(cache)}) -> {cache_path}",
        )
        builder.add_file(cache_path, "api_json", hf_path=f"2026_2027_new/{cache_path.name}",
                         source_record_id=f"open_meteo:{tag}", artifact_version="1")
        mirror = Path(paths.raw_dir) / "open_meteo" / cache_path.name
        mirror.parent.mkdir(parents=True, exist_ok=True)
        write_json_atomic(mirror, cache)
        builder.add_file(mirror, "api_json", hf_path=f"raw_data/open_meteo/{mirror.name}",
                         source_record_id=f"open_meteo:{tag}:mirror", artifact_version="1")
        if added < missing_count:
            return builder.build(
                capture_id=capture_id or f"open_meteo_{mode}",
                completed=False,
                blocked_reason=f"Open-Meteo fetched {added}/{missing_count} missing weather key(s) for {code}",
            )
        return builder.build(capture_id=capture_id or f"open_meteo_{mode}")
