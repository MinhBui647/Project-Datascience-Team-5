"""Real-time live sync service for active EPL season (football-data.co.uk + FPL API + Understat/HF fallback)."""
from __future__ import annotations

from datetime import datetime, timezone
import importlib.util
import io
import json
import logging
import os
from pathlib import Path
import sys
import threading
from typing import Any
import urllib.request
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from ..core.config import CLEAN_DIR, REPO_ROOT
from ..core.store import _REFRESH_LOCK, _STORE_LOCK, reload_store, set_syncing

logger = logging.getLogger(__name__)

CURRENT_SEASON = "2026/27"
SEASON_START_YEAR = 2026
SEASON_CODE = "2627"
SEASON_DIR_LABEL = "2026_2027"
DATA_CLEAN_DIR = REPO_ROOT / "data" / "clean"

FD_LIVE_URL = f"https://www.football-data.co.uk/mmz4281/{SEASON_CODE}/E0.csv"
HF_FD_FALLBACK_URL = (
    f"https://huggingface.co/datasets/Toibinguz/epl-premier-league-dataset/"
    f"resolve/main/2026_2027_new/football_data_raw_{SEASON_CODE}.csv"
)
FPL_FIXTURES_URL = "https://fantasy.premierleague.com/api/fixtures/"
FPL_BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
UNDERSTAT_LIVE_URL = f"https://understat.com/getLeagueData/EPL/{SEASON_START_YEAR}"
HF_UNDERSTAT_FALLBACK_URL = (
    f"https://huggingface.co/datasets/Toibinguz/epl-premier-league-dataset/"
    f"resolve/main/2026_2027_new/understat_raw_{SEASON_DIR_LABEL}.json"
)

GRAPH_FEATURE_COLS = [
    "gr_pagerank_home",
    "gr_pagerank_away",
    "gr_pagerank_log_ratio",
    "gr_common_opp_diff",
    "gr_common_opp_n",
    "gr_trans2_diff",
    "gr_h2h_share",
    "gr_h2h_gd",
    "gr_h2h_weight",
]

_HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/csv, text/plain, */*",
}

_SYNC_LOCK = threading.Lock()
_STATUS_LOCK = threading.Lock()
_SYNC_STATUS: dict[str, Any] = {
    "last_sync_at": "",
    "sync_source": "",
    "last_sync_status": "idle",
    "last_added_matches": 0,
    "last_updated_matches": 0,
}

_LONDON_TZ = ZoneInfo("Europe/London")


def get_sync_status() -> dict[str, Any]:
    with _STATUS_LOCK:
        return dict(_SYNC_STATUS)


def _set_sync_status(
    *,
    last_sync_at: str,
    sync_source: str,
    last_sync_status: str,
    last_added_matches: int,
    last_updated_matches: int,
) -> None:
    with _STATUS_LOCK:
        _SYNC_STATUS["last_sync_at"] = last_sync_at
        _SYNC_STATUS["sync_source"] = sync_source
        _SYNC_STATUS["last_sync_status"] = last_sync_status
        _SYNC_STATUS["last_added_matches"] = last_added_matches
        _SYNC_STATUS["last_updated_matches"] = last_updated_matches


def _http_get_bytes(url: str, timeout: float = 15.0, extra_headers: dict[str, str] | None = None) -> bytes:
    headers = dict(_HTTP_HEADERS)
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _atomic_write_csv(df: pd.DataFrame, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".tmp")
    try:
        df.to_csv(tmp, index=False)
        os.replace(tmp, dest)
    except Exception:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        raise


def _stage_csv(df: pd.DataFrame, dest: Path) -> tuple[Path, Path]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".tmp")
    try:
        df.to_csv(tmp, index=False)
        return tmp, dest
    except Exception:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        raise


def _commit_staged(staged: list[tuple[Path, Path]]) -> None:
    with _STORE_LOCK:
        try:
            for tmp, dest in staged:
                os.replace(tmp, dest)
        except Exception:
            for tmp, _ in staged:
                if tmp.exists():
                    tmp.unlink(missing_ok=True)
            raise


def _mirror_staged(df: pd.DataFrame, filename: str) -> list[tuple[Path, Path]]:
    staged: list[tuple[Path, Path]] = []
    if DATA_CLEAN_DIR.exists():
        staged.append(_stage_csv(df, DATA_CLEAN_DIR / filename))
    return staged


def _load_club_mappings() -> dict[str, dict[str, str]]:
    master_path = REPO_ROOT / "data" / "00_master_entities" / "club_mapping.csv"
    extra_path = CLEAN_DIR / "club_mapping_extra.csv"

    frames = []
    if master_path.exists():
        frames.append(pd.read_csv(master_path))
    if extra_path.exists():
        frames.append(pd.read_csv(extra_path))
    if not frames:
        raise FileNotFoundError("Không tìm thấy club_mapping.csv để chuẩn hóa tên CLB.")

    m = pd.concat(frames, ignore_index=True)
    m = m.drop_duplicates(subset=["club_id"], keep="first")

    cid_to_std = {str(r.club_id): str(r.name_standard) for r in m.itertuples() if pd.notna(r.club_id) and pd.notna(r.name_standard)}

    fd_to_cid: dict[str, str] = {}
    us_to_cid: dict[str, str] = {}
    fpl_to_cid: dict[str, str] = {}
    std_to_cid: dict[str, str] = {}

    for r in m.itertuples():
        cid = str(r.club_id)
        if pd.notna(getattr(r, "name_standard", None)):
            std_to_cid[str(r.name_standard).strip()] = cid
        if pd.notna(getattr(r, "name_football_data", None)):
            fd_to_cid[str(r.name_football_data).strip()] = cid
        if pd.notna(getattr(r, "name_understat", None)):
            us_to_cid[str(r.name_understat).strip()] = cid
        if pd.notna(getattr(r, "name_fpl", None)):
            fpl_to_cid[str(r.name_fpl).strip()] = cid

    return {
        "cid_to_std": cid_to_std,
        "fd_to_cid": fd_to_cid,
        "us_to_cid": us_to_cid,
        "fpl_to_cid": fpl_to_cid,
        "std_to_cid": std_to_cid,
    }


def _parse_fd_dates(series: pd.Series) -> pd.Series:
    s = series.astype(str).str.strip()
    four = pd.to_datetime(s, format="%d/%m/%Y", errors="coerce")
    two = pd.to_datetime(s, format="%d/%m/%y", errors="coerce")
    iso = pd.to_datetime(s, format="%Y-%m-%d", errors="coerce")
    return four.fillna(two).fillna(iso)


def _fetch_fd_matches(mappings: dict[str, dict[str, str]]) -> tuple[dict[str, dict[str, Any]], str]:
    raw_bytes: bytes | None = None
    source_name = ""
    for url, label in (
        (FD_LIVE_URL, "football-data.co.uk"),
        (HF_FD_FALLBACK_URL, "huggingface-2627"),
    ):
        try:
            payload = _http_get_bytes(url, timeout=15.0)
            if len(payload) > 100:
                raw_bytes = payload
                source_name = label
                break
        except Exception as exc:
            logger.warning("Live sync %s failed: %s", label, exc)

    if raw_bytes is None:
        return {}, ""

    raw = pd.read_csv(io.BytesIO(raw_bytes), encoding="latin-1", on_bad_lines="skip", low_memory=False)
    raw.columns = raw.columns.str.replace("ï»¿", "", regex=False).str.replace("\ufeff", "", regex=False).str.strip()
    raw = raw.dropna(subset=["HomeTeam", "AwayTeam", "FTHG", "FTAG"]).copy()
    if raw.empty:
        return {}, source_name

    raw["_dt"] = _parse_fd_dates(raw["Date"])
    raw = raw[raw["_dt"].notna()].copy()

    fd_to_cid = mappings["fd_to_cid"]
    std_to_cid = mappings["std_to_cid"]
    cid_to_std = mappings["cid_to_std"]

    def _resolve_cid(name: Any) -> str | None:
        key = str(name).strip()
        return fd_to_cid.get(key) or std_to_cid.get(key)

    def _num_val(val: Any, as_int: bool = False) -> Any:
        if val is None or pd.isna(val):
            return np.nan
        try:
            f = float(val)
        except (TypeError, ValueError):
            return np.nan
        if not np.isfinite(f):
            return np.nan
        return int(round(f)) if as_int else f

    rows: dict[str, dict[str, Any]] = {}
    for _, r in raw.iterrows():
        h_cid = _resolve_cid(r.get("HomeTeam"))
        a_cid = _resolve_cid(r.get("AwayTeam"))
        if not h_cid or not a_cid:
            logger.warning("Skipping unmapped football-data team: %s vs %s", r.get("HomeTeam"), r.get("AwayTeam"))
            continue

        hg = _num_val(r.get("FTHG"), as_int=True)
        ag = _num_val(r.get("FTAG"), as_int=True)
        if pd.isna(hg) or pd.isna(ag):
            continue

        ftr = str(r.get("FTR", "")).strip()
        if ftr not in ("H", "D", "A"):
            ftr = "H" if hg > ag else ("A" if hg < ag else "D")

        ht_hg = _num_val(r.get("HTHG"), as_int=True)
        ht_ag = _num_val(r.get("HTAG"), as_int=True)
        ht_score = f"{ht_hg}-{ht_ag}" if not pd.isna(ht_hg) and not pd.isna(ht_ag) else np.nan
        ht_res = str(r.get("HTR", "")).strip()
        if ht_res not in ("H", "D", "A"):
            if not pd.isna(ht_hg) and not pd.isna(ht_ag):
                ht_res = "H" if ht_hg > ht_ag else ("A" if ht_hg < ht_ag else "D")
            else:
                ht_res = np.nan

        kickoff_raw = r.get("Time")
        kickoff = str(kickoff_raw).strip() if pd.notna(kickoff_raw) and str(kickoff_raw).strip() else np.nan

        ref_raw = r.get("Referee")
        referee = str(ref_raw).strip() if pd.notna(ref_raw) and str(ref_raw).strip() else np.nan

        mid = f"EPL_{SEASON_START_YEAR}_{SEASON_START_YEAR + 1}_{h_cid}_{a_cid}"
        rows[mid] = {
            "match_id": mid,
            "league": "Premier League",
            "league_code": "E0",
            "season": CURRENT_SEASON,
            "season_start_year": SEASON_START_YEAR,
            "date": r["_dt"].strftime("%Y-%m-%d"),
            "kickoff_time": kickoff,
            "home_club_id": h_cid,
            "home_team": cid_to_std.get(h_cid, str(r.get("HomeTeam")).strip()),
            "away_club_id": a_cid,
            "away_team": cid_to_std.get(a_cid, str(r.get("AwayTeam")).strip()),
            "score": f"{hg}-{ag}",
            "home_goals": hg,
            "away_goals": ag,
            "result": ftr,
            "ht_score": ht_score,
            "ht_home_goals": ht_hg,
            "ht_away_goals": ht_ag,
            "ht_result": ht_res,
            "home_shots": _num_val(r.get("HS"), as_int=True),
            "away_shots": _num_val(r.get("AS"), as_int=True),
            "home_shots_on_target": _num_val(r.get("HST"), as_int=True),
            "away_shots_on_target": _num_val(r.get("AST"), as_int=True),
            "home_corners": _num_val(r.get("HC"), as_int=True),
            "away_corners": _num_val(r.get("AC"), as_int=True),
            "home_fouls": _num_val(r.get("HF"), as_int=True),
            "away_fouls": _num_val(r.get("AF"), as_int=True),
            "home_yellow_cards": _num_val(r.get("HY"), as_int=True),
            "away_yellow_cards": _num_val(r.get("AY"), as_int=True),
            "home_red_cards": _num_val(r.get("HR"), as_int=True),
            "away_red_cards": _num_val(r.get("AR"), as_int=True),
            "referee": referee,
            "source_flags": "FD",
            "attendance_imputed": False,
            "season_complete": False,
            "status": "played",
            "provisional": False,
            "postponed": False,
        }
    return rows, source_name


def _fetch_fpl_data(
    mappings: dict[str, dict[str, str]],
) -> tuple[dict[str, int], dict[str, dict[str, Any]]]:
    """Return (gameweek_by_match_id, finished_fpl_rows_by_match_id). Non-fatal on network failure."""
    gw_map: dict[str, int] = {}
    finished_rows: dict[str, dict[str, Any]] = {}
    try:
        boot = json.loads(_http_get_bytes(FPL_BOOTSTRAP_URL, timeout=12.0).decode("utf-8"))
        fixtures = json.loads(_http_get_bytes(FPL_FIXTURES_URL, timeout=12.0).decode("utf-8"))
    except Exception as exc:
        logger.warning("FPL API sync failed (non-fatal): %s", exc)
        return gw_map, finished_rows

    fpl_to_cid = mappings["fpl_to_cid"]
    std_to_cid = mappings["std_to_cid"]
    cid_to_std = mappings["cid_to_std"]

    team_id_to_cid: dict[int, str] = {}
    for t in boot.get("teams", []):
        name = str(t.get("name", "")).strip()
        short_name = str(t.get("short_name", "")).strip()
        cid = fpl_to_cid.get(name) or std_to_cid.get(name)
        if not cid and short_name in cid_to_std:
            cid = short_name
        if cid:
            team_id_to_cid[int(t["id"])] = cid

    for fx in fixtures:
        h_cid = team_id_to_cid.get(int(fx.get("team_h", -1)))
        a_cid = team_id_to_cid.get(int(fx.get("team_a", -1)))
        if not h_cid or not a_cid:
            continue
        mid = f"EPL_{SEASON_START_YEAR}_{SEASON_START_YEAR + 1}_{h_cid}_{a_cid}"
        ev = fx.get("event")
        if ev is not None:
            try:
                gw_map[mid] = int(ev)
            except (TypeError, ValueError):
                pass

        if fx.get("finished") and fx.get("team_h_score") is not None and fx.get("team_a_score") is not None:
            ko_raw = fx.get("kickoff_time")
            if not ko_raw:
                continue
            try:
                dt_utc = datetime.fromisoformat(str(ko_raw).replace("Z", "+00:00"))
                dt_lon = dt_utc.astimezone(_LONDON_TZ)
                date_str = dt_lon.strftime("%Y-%m-%d")
                time_str = dt_lon.strftime("%H:%M")
            except Exception:
                continue

            hg = int(fx["team_h_score"])
            ag = int(fx["team_a_score"])
            finished_rows[mid] = {
                "match_id": mid,
                "league": "Premier League",
                "league_code": "E0",
                "season": CURRENT_SEASON,
                "season_start_year": SEASON_START_YEAR,
                "date": date_str,
                "kickoff_time": time_str,
                "home_club_id": h_cid,
                "home_team": cid_to_std.get(h_cid, h_cid),
                "away_club_id": a_cid,
                "away_team": cid_to_std.get(a_cid, a_cid),
                "score": f"{hg}-{ag}",
                "home_goals": hg,
                "away_goals": ag,
                "result": "H" if hg > ag else ("A" if hg < ag else "D"),
                "gameweek": int(ev) if ev is not None else np.nan,
                "source_flags": "FPL",
                "attendance_imputed": False,
                "season_complete": False,
                "status": "played",
                "provisional": True,
                "postponed": False,
            }

    return gw_map, finished_rows


def _fetch_understat_xg(mappings: dict[str, dict[str, str]]) -> dict[str, tuple[float, float]]:
    """Fetch 2026/27 xG map[match_id] -> (home_xg, away_xg). Non-fatal on failure."""
    us_to_cid = mappings["us_to_cid"]
    std_to_cid = mappings["std_to_cid"]

    payload: dict[str, Any] | None = None
    for url, extra_headers, label in (
        (
            UNDERSTAT_LIVE_URL,
            {"X-Requested-With": "XMLHttpRequest", "Referer": f"https://understat.com/league/EPL/{SEASON_START_YEAR}"},
            "understat.com",
        ),
        (HF_UNDERSTAT_FALLBACK_URL, None, "huggingface-understat"),
    ):
        try:
            raw = _http_get_bytes(url, timeout=12.0, extra_headers=extra_headers)
            parsed = json.loads(raw.decode("utf-8"))
            if isinstance(parsed, dict) and isinstance(parsed.get("dates"), list):
                payload = parsed
                break
        except Exception as exc:
            logger.debug("Understat source %s unavailable: %s", label, exc)

    if not payload:
        return {}

    xg_map: dict[str, tuple[float, float]] = {}
    for m in payload.get("dates", []):
        if not m.get("isResult"):
            continue
        h_name = str((m.get("h") or {}).get("title", "")).strip()
        a_name = str((m.get("a") or {}).get("title", "")).strip()
        h_cid = us_to_cid.get(h_name) or std_to_cid.get(h_name)
        a_cid = us_to_cid.get(a_name) or std_to_cid.get(a_name)
        if not h_cid or not a_cid:
            continue
        xg = m.get("xG") or {}
        try:
            hxg = float(xg["h"])
            axg = float(xg["a"])
        except (KeyError, TypeError, ValueError):
            continue
        if np.isfinite(hxg) and np.isfinite(axg):
            mid = f"EPL_{SEASON_START_YEAR}_{SEASON_START_YEAR + 1}_{h_cid}_{a_cid}"
            xg_map[mid] = (round(hxg, 4), round(axg, 4))
    return xg_map


def _load_module_from_path(name: str, file_path: Path):
    spec = importlib.util.spec_from_file_location(name, str(file_path))
    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot load module {name} from {file_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _rebuild_features_and_master(matches_df: pd.DataFrame, changed_match_ids: set[str]) -> None:
    prep_dir = str(REPO_ROOT / "Data integration and preprocessing")
    inserted = False
    if prep_dir not in sys.path:
        sys.path.insert(0, prep_dir)
        inserted = True
    try:
        features_mod = _load_module_from_path(
            "khdl_prep_features",
            REPO_ROOT / "Data integration and preprocessing" / "features.py",
        )
    finally:
        if inserted and prep_dir in sys.path:
            sys.path.remove(prep_dir)

    out = features_mod.build_features(matches_df)
    cols = features_mod.feature_columns(out)
    final_features = out[features_mod.ID_COLS + cols + features_mod.TARGETS].copy()

    ints = [
        "gameweek",
        "home_goals",
        "away_goals",
        "home_position",
        "away_position",
        "position_diff",
    ] + [f"{s}_{k}" for s in ("home", "away") for k in features_mod.COUNT_KEYS]
    for col in ints:
        if col in final_features.columns:
            final_features[col] = pd.to_numeric(final_features[col], errors="coerce").round().astype("Int64")

    final_features = final_features.sort_values(
        ["status", "season", "date", "kickoff_time"],
        ascending=[True, True, True, True],
        key=lambda s: s.map({"played": 0, "upcoming": 1}) if s.name == "status" else s,
        kind="stable",
    ).reset_index(drop=True)

    staged: list[tuple[Path, Path]] = [_stage_csv(final_features, CLEAN_DIR / "features.csv")]
    staged.extend(_mirror_staged(final_features, "features.csv"))

    # Compute graph features (gr_*) incrementally for new/changed match_ids AND any later dates
    graph_mod = _load_module_from_path(
        "khdl_build_graph_features",
        REPO_ROOT / "link_analysis" / "src" / "build_graph_features.py",
    )

    graph_csv_path = REPO_ROOT / "link_analysis" / "results" / "graph_features_matches.csv"
    master_path = CLEAN_DIR / "master_features.csv"
    graph_out_cols = ["match_id", "season", "date", "home_team", "away_team", *GRAPH_FEATURE_COLS]
    existing_gr = pd.DataFrame()
    if graph_csv_path.exists():
        old_graph = pd.read_csv(graph_csv_path, low_memory=False)
        if {"match_id", *GRAPH_FEATURE_COLS}.issubset(old_graph.columns):
            existing_gr = old_graph[[c for c in graph_out_cols if c in old_graph.columns]].drop_duplicates(
                subset=["match_id"]
            )
    elif master_path.exists():
        old_master = pd.read_csv(master_path, low_memory=False)
        if {"match_id", *GRAPH_FEATURE_COLS}.issubset(old_master.columns):
            existing_gr = old_master[[c for c in graph_out_cols if c in old_master.columns]].drop_duplicates(
                subset=["match_id"]
            )

    existing_ids = set(existing_gr["match_id"].astype(str)) if not existing_gr.empty else set()
    need_ids = (set(final_features["match_id"].astype(str)) - existing_ids) | set(changed_match_ids)
    if changed_match_ids:
        match_dates = pd.to_datetime(matches_df["date"], errors="coerce")
        changed_mask = matches_df["match_id"].astype(str).isin(changed_match_ids)
        min_changed_date = match_dates[changed_mask].min()
        if pd.notna(min_changed_date):
            later_ids = set(matches_df.loc[match_dates > min_changed_date, "match_id"].astype(str))
            need_ids |= later_ids

    if need_ids:
        played_df = matches_df[
            (matches_df["status"].astype(str).str.lower() == "played")
            & matches_df["home_goals"].notna()
            & matches_df["away_goals"].notna()
        ].copy()
        targets_df = matches_df[matches_df["match_id"].astype(str).isin(need_ids)].copy()
        new_gr = graph_mod.build(played_df, targets_df)[graph_out_cols]
        if not existing_gr.empty:
            kept_gr = existing_gr[~existing_gr["match_id"].astype(str).isin(need_ids)]
            all_gr = pd.concat([kept_gr, new_gr], ignore_index=True)
        else:
            all_gr = new_gr
    else:
        all_gr = existing_gr

    all_gr = all_gr.drop_duplicates(subset=["match_id"], keep="last")
    if all_gr.empty or len(all_gr) < len(final_features) or not set(graph_out_cols).issubset(all_gr.columns):
        played_df = matches_df[
            (matches_df["status"].astype(str).str.lower() == "played")
            & matches_df["home_goals"].notna()
            & matches_df["away_goals"].notna()
        ].copy()
        all_gr = graph_mod.build(played_df, matches_df)[graph_out_cols]

    # Align graph_features_matches.csv rows with matches_df order
    all_gr = matches_df[["match_id"]].merge(all_gr[graph_out_cols], on="match_id", how="inner", validate="one_to_one")

    target_cols = ["home_goals", "away_goals", "result"]
    base_cols = [c for c in final_features.columns if c not in target_cols]
    master_df = (
        final_features[base_cols]
        .merge(all_gr[["match_id", *GRAPH_FEATURE_COLS]], on="match_id", how="left", validate="one_to_one")
        .merge(final_features[["match_id", *target_cols]], on="match_id", how="inner", validate="one_to_one")
    )

    staged.append(_stage_csv(all_gr, graph_csv_path))
    staged.append(_stage_csv(master_df, master_path))
    staged.extend(_mirror_staged(master_df, "master_features.csv"))
    return staged


def sync_live_matches(force_rebuild: bool = False) -> dict[str, Any]:
    """Pull latest 2026/27 EPL matches from live public APIs and update clean/*.csv atomically."""
    with _SYNC_LOCK:
        matches_path = CLEAN_DIR / "matches.csv"
        if not matches_path.exists():
            raise FileNotFoundError(f"Không tìm thấy {matches_path}.")

        mappings = _load_club_mappings()
        fd_rows, fd_source = _fetch_fd_matches(mappings)
        gw_map, fpl_finished = _fetch_fpl_data(mappings)
        xg_map = _fetch_understat_xg(mappings)

        sources_used = [s for s in (fd_source, "fpl-api" if (gw_map or fpl_finished) else "", "understat" if xg_map else "") if s]
        sync_source_label = " + ".join(sources_used) if sources_used else "local-only"

        old_matches = pd.read_csv(matches_path, low_memory=False)
        cols = list(old_matches.columns)

        # Enrich FD rows with gameweek & Understat xG where available
        for mid, row in fd_rows.items():
            if mid in gw_map:
                row["gameweek"] = gw_map[mid]
            if mid in xg_map:
                row["home_xg"], row["away_xg"] = xg_map[mid]
                row["source_flags"] = "FD+US"

        # Add FPL finished matches not yet in FD as provisional
        candidate_rows = dict(fd_rows)
        for mid, row in fpl_finished.items():
            if mid not in candidate_rows:
                if mid in xg_map:
                    row["home_xg"], row["away_xg"] = xg_map[mid]
                    row["source_flags"] = "FPL+US"
                candidate_rows[mid] = row

        existing_idx: dict[str, int] = {
            str(mid): idx for idx, mid in enumerate(old_matches["match_id"].astype(str))
        }

        added_ids: set[str] = set()
        updated_ids: set[str] = set()
        new_records: list[dict[str, Any]] = []

        for mid, cand in candidate_rows.items():
            if mid not in existing_idx:
                rec = {c: np.nan for c in cols}
                rec.update(cand)
                new_records.append(rec)
                added_ids.add(mid)
                continue

            idx = existing_idx[mid]
            is_prov = bool(old_matches.at[idx, "provisional"]) if "provisional" in old_matches.columns and pd.notna(old_matches.at[idx, "provisional"]) else False
            is_upcoming = str(old_matches.at[idx, "status"]).strip().lower() != "played"

            # Replace provisional/upcoming rows when official FD (or newer FPL finished) arrives
            if (is_prov and not cand.get("provisional", False)) or is_upcoming:
                for k, v in cand.items():
                    if k in old_matches.columns and pd.notna(v):
                        old_matches.at[idx, k] = v
                updated_ids.add(mid)
                continue

            # Non-intrusive enrichment of missing gameweek / xG on existing 2026/27 played rows
            if "gameweek" in old_matches.columns and pd.isna(old_matches.at[idx, "gameweek"]) and mid in gw_map:
                old_matches.at[idx, "gameweek"] = gw_map[mid]
                updated_ids.add(mid)
            if mid in xg_map and "home_xg" in old_matches.columns and pd.isna(old_matches.at[idx, "home_xg"]):
                old_matches.at[idx, "home_xg"], old_matches.at[idx, "away_xg"] = xg_map[mid]
                updated_ids.add(mid)

        # Also enrich any existing 2026/27 played rows missing gameweek/xG even if FD didn't return them
        if gw_map or xg_map:
            cur_mask = old_matches["season"].astype(str) == CURRENT_SEASON
            for idx in old_matches.index[cur_mask]:
                mid = str(old_matches.at[idx, "match_id"])
                if "gameweek" in old_matches.columns and pd.isna(old_matches.at[idx, "gameweek"]) and mid in gw_map:
                    old_matches.at[idx, "gameweek"] = gw_map[mid]
                    updated_ids.add(mid)
                if mid in xg_map and "home_xg" in old_matches.columns and pd.isna(old_matches.at[idx, "home_xg"]):
                    old_matches.at[idx, "home_xg"], old_matches.at[idx, "away_xg"] = xg_map[mid]
                    updated_ids.add(mid)

        if new_records:
            new_df = pd.DataFrame(new_records, columns=cols)
            out_matches = pd.concat([old_matches, new_df], ignore_index=True)
        else:
            out_matches = old_matches

        changed_ids = added_ids | updated_ids
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        if changed_ids or force_rebuild:
            int_like_cols = [
                "season_start_year",
                "home_goals",
                "away_goals",
                "ht_home_goals",
                "ht_away_goals",
                "home_shots",
                "away_shots",
                "home_shots_on_target",
                "away_shots_on_target",
                "home_corners",
                "away_corners",
                "home_fouls",
                "away_fouls",
                "home_yellow_cards",
                "away_yellow_cards",
                "home_red_cards",
                "away_red_cards",
                "gameweek",
                "fm_match_id",
            ]
            for c in int_like_cols:
                if c in out_matches.columns:
                    out_matches[c] = pd.to_numeric(out_matches[c], errors="coerce").round().astype("Int64")

            out_matches = out_matches.sort_values(
                ["season", "date", "kickoff_time", "home_club_id"],
                na_position="first",
                kind="stable",
            ).reset_index(drop=True)

            staged: list[tuple[Path, Path]] = [_stage_csv(out_matches, matches_path)]
            staged.extend(_mirror_staged(out_matches, "matches.csv"))
            staged.extend(_rebuild_features_and_master(out_matches, changed_ids))
            _commit_staged(staged)

        played = out_matches[out_matches["status"].astype(str).str.lower() == "played"]
        latest_date = str(played["date"].max()) if not played.empty else ""
        latest_season_count = int((played["season"].astype(str) == CURRENT_SEASON).sum())

        sync_state = "updated" if changed_ids else ("rebuilt" if force_rebuild else "up_to_date")
        _set_sync_status(
            last_sync_at=now_str,
            sync_source=sync_source_label,
            last_sync_status=sync_state,
            last_added_matches=len(added_ids),
            last_updated_matches=len(updated_ids),
        )

        logger.info(
            "Live sync complete (%s): added=%d, updated=%d, latest_date=%s, 26/27=%d, source=%s",
            sync_state,
            len(added_ids),
            len(updated_ids),
            latest_date,
            latest_season_count,
            sync_source_label,
        )
        return {
            "status": sync_state,
            "added_matches": len(added_ids),
            "updated_matches": len(updated_ids),
            "latest_match_date": latest_date,
            "latest_season_matches": latest_season_count,
            "total_matches": int(len(played)),
            "last_sync_at": now_str,
            "sync_source": sync_source_label,
        }


def start_background_sync_loop(interval_sec: int | None = None) -> threading.Event:
    """Start a daemon thread that syncs live EPL matches shortly after startup and periodically thereafter."""
    if interval_sec is None:
        try:
            interval_sec = max(60, int(os.getenv("LIVE_SYNC_INTERVAL_SEC", "300")))
        except ValueError:
            interval_sec = 300

    stop_event = threading.Event()

    def _worker() -> None:
        # Let FastAPI bind cleanly before running the initial live fetch
        if stop_event.wait(1.0):
            return
        while not stop_event.is_set():
            if _REFRESH_LOCK.acquire(blocking=False):
                try:
                    set_syncing(True)
                    res = sync_live_matches(force_rebuild=False)
                    if res["added_matches"] > 0 or res["updated_matches"] > 0:
                        reload_store()
                except Exception as exc:
                    logger.warning("Background live sync error: %s", exc)
                    _set_sync_status(
                        last_sync_at=datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                        sync_source="error",
                        last_sync_status=f"error:{type(exc).__name__}",
                        last_added_matches=0,
                        last_updated_matches=0,
                    )
                finally:
                    set_syncing(False)
                    _REFRESH_LOCK.release()
            if stop_event.wait(float(interval_sec)):
                break

    thread = threading.Thread(target=_worker, name="epl-live-sync", daemon=True)
    thread.start()
    return stop_event
