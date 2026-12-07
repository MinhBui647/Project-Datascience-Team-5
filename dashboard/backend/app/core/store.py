"""Singleton cached DataStore loading clean CSVs, Link Analysis outputs, and trained joblib bundle."""
from __future__ import annotations

from datetime import datetime
import hashlib
import json
import logging
import math
from pathlib import Path
import threading
import time
from typing import Any

import joblib
import pandas as pd

from .config import CLEAN_DIR, LINK_DIR, MODELING_DIR

# Import modeling classes BEFORE joblib.load so custom transformers like ClipPercentile resolve
from modeling.preprocessing import ClipPercentile  # noqa: F401
from modeling.poisson_dc import matrix_to_hda, predict_lams, score_matrix  # noqa: F401
from modeling.models import proba_HDA  # noqa: F401




# Explicit mapping for all 46 clubs in clean/matches.csv -> PNG logo filename (or None for styled crest)
CLUB_META: dict[str, dict[str, str | None]] = {
    "ARS": {"name": "Arsenal", "short": "ARS", "logo_slug": "arsenal"},
    "AVL": {"name": "Aston Villa", "short": "AVL", "logo_slug": "aston_villa"},
    "BIR": {"name": "Birmingham", "short": "BIR", "logo_slug": "birmingham_city"},
    "BLB": {"name": "Blackburn", "short": "BLB", "logo_slug": "blackburn_rovers"},
    "BLP": {"name": "Blackpool", "short": "BLP", "logo_slug": "blackpool"},
    "BOL": {"name": "Bolton", "short": "BOL", "logo_slug": "bolton_wanderers"},
    "BOU": {"name": "Bournemouth", "short": "BOU", "logo_slug": "bournemouth"},
    "BRA": {"name": "Bradford", "short": "BRA", "logo_slug": None},
    "BRE": {"name": "Brentford", "short": "BRE", "logo_slug": "brentford"},
    "BHA": {"name": "Brighton", "short": "BHA", "logo_slug": "brighton_hove_albion"},
    "BUR": {"name": "Burnley", "short": "BUR", "logo_slug": "burnley"},
    "CAR": {"name": "Cardiff", "short": "CAR", "logo_slug": "cardiff_city"},
    "CHA": {"name": "Charlton", "short": "CHA", "logo_slug": None},
    "CHE": {"name": "Chelsea", "short": "CHE", "logo_slug": "chelsea"},
    "COV": {"name": "Coventry", "short": "COV", "logo_slug": "coventry_city"},
    "CRY": {"name": "Crystal Palace", "short": "CRY", "logo_slug": "crystal_palace"},
    "DER": {"name": "Derby", "short": "DER", "logo_slug": None},
    "EVE": {"name": "Everton", "short": "EVE", "logo_slug": "everton"},
    "FUL": {"name": "Fulham", "short": "FUL", "logo_slug": "fulham"},
    "HUD": {"name": "Huddersfield", "short": "HUD", "logo_slug": "huddersfield_town"},
    "HUL": {"name": "Hull", "short": "HUL", "logo_slug": "hull_city"},
    "IPS": {"name": "Ipswich", "short": "IPS", "logo_slug": "ipswich_town"},
    "LEE": {"name": "Leeds", "short": "LEE", "logo_slug": "leeds_united"},
    "LEI": {"name": "Leicester", "short": "LEI", "logo_slug": "leicester_city"},
    "LIV": {"name": "Liverpool", "short": "LIV", "logo_slug": "liverpool"},
    "LUT": {"name": "Luton", "short": "LUT", "logo_slug": "luton_town"},
    "MCI": {"name": "Manchester City", "short": "MCI", "logo_slug": "manchester_city"},
    "MUN": {"name": "Manchester United", "short": "MUN", "logo_slug": "manchester_united"},
    "MID": {"name": "Middlesbrough", "short": "MID", "logo_slug": "middlesbrough"},
    "NEW": {"name": "Newcastle", "short": "NEW", "logo_slug": "newcastle_united"},
    "NOR": {"name": "Norwich", "short": "NOR", "logo_slug": "norwich_city"},
    "NFO": {"name": "Nottingham Forest", "short": "NFO", "logo_slug": "nottingham_forest"},
    "POR": {"name": "Portsmouth", "short": "POR", "logo_slug": None},
    "QPR": {"name": "QPR", "short": "QPR", "logo_slug": "queens_park_rangers"},
    "REA": {"name": "Reading", "short": "REA", "logo_slug": "reading"},
    "SHU": {"name": "Sheffield United", "short": "SHU", "logo_slug": "sheffield_united"},
    "SOU": {"name": "Southampton", "short": "SOU", "logo_slug": "southampton"},
    "STK": {"name": "Stoke", "short": "STK", "logo_slug": "stoke_city"},
    "SUN": {"name": "Sunderland", "short": "SUN", "logo_slug": "sunderland"},
    "SWA": {"name": "Swansea", "short": "SWA", "logo_slug": "swansea_city"},
    "TOT": {"name": "Tottenham", "short": "TOT", "logo_slug": "tottenham_hotspur"},
    "WAT": {"name": "Watford", "short": "WAT", "logo_slug": "watford"},
    "WBA": {"name": "West Brom", "short": "WBA", "logo_slug": "west_bromwich_albion"},
    "WHU": {"name": "West Ham", "short": "WHU", "logo_slug": "west_ham_united"},
    "WIG": {"name": "Wigan", "short": "WIG", "logo_slug": "wigan_athletic"},
    "WOL": {"name": "Wolves", "short": "WOL", "logo_slug": "wolverhampton_wanderers"},
}

NAME_TO_CLUB_ID: dict[str, str] = {
    str(meta["name"]): cid for cid, meta in CLUB_META.items()
}


def clean_float(val: Any, digits: int | None = None) -> float | None:
    """Convert NaN/Inf/non-numeric values safely to None for JSON serialization."""
    if val is None:
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f):
        return None
    return round(f, digits) if digits is not None else f


def clean_int(val: Any) -> int | None:
    if val is None:
        return None
    try:
        f = float(val)
        if not math.isfinite(f):
            return None
        return int(round(f))
    except (TypeError, ValueError):
        return None


def get_club_meta(team_or_id: str) -> dict[str, str | None]:
    value = team_or_id.strip()
    cid = next((key for key in CLUB_META if key.casefold() == value.casefold()), None)
    if cid:
        return {"club_id": cid, **CLUB_META[cid]}
    cid = next((key for name, key in NAME_TO_CLUB_ID.items() if name.casefold() == value.casefold()), None)
    if cid:
        return {"club_id": cid, **CLUB_META[cid]}
    short = value[:3].upper()
    return {"club_id": value, "name": value, "short": short, "logo_slug": None}


def resolve_team_name(value: str, teams: list[str]) -> str:
    """Resolve exact names or registered club codes; never guess from a prefix."""
    key = value.strip().casefold()
    direct = next((team for team in teams if team.casefold() == key), None)
    if direct is not None:
        return direct
    canonical = str(get_club_meta(value)["name"])
    return next((team for team in teams if team.casefold() == canonical.casefold()), value.strip())


logger = logging.getLogger(__name__)


def _watched_files() -> list[Path]:
    return [
        CLEAN_DIR / "matches.csv",
        CLEAN_DIR / "master_features.csv",
        CLEAN_DIR / "qa_report.json",
        MODELING_DIR / "predictions_test.csv",
        MODELING_DIR / "test_metrics.csv",
        MODELING_DIR / "hypothesis_tests.csv",
        MODELING_DIR / "run_info.json",
        MODELING_DIR / "final_models.joblib",
        LINK_DIR / "node_metrics_alltime.csv",
        LINK_DIR / "edges_alltime.csv",
        LINK_DIR / "node_metrics_by_season.csv",
        LINK_DIR / "notable_pairs.csv",
        LINK_DIR / "evaluation_summary.csv",
        LINK_DIR / "network_summary.json",
    ]


def _compute_data_signature() -> tuple[tuple[str, float, int], ...]:
    sig: list[tuple[str, float, int]] = []
    for path in _watched_files():
        if path.exists():
            st = path.stat()
            sig.append((str(path), st.st_mtime, st.st_size))
    return tuple(sig)


def _split_played_upcoming(df: pd.DataFrame, require_targets: bool = True) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Separate valid played rows from upcoming/postponed/incomplete rows and sort safely by parsed date."""
    work = df.copy()
    dt = pd.to_datetime(work["date"], errors="coerce")
    work["_dt_sort"] = dt
    work["date"] = dt.dt.strftime("%Y-%m-%d")

    played_mask = pd.Series(True, index=work.index)
    if "status" in work.columns:
        played_mask &= work["status"].astype(str).str.strip().str.lower().eq("played")
    if require_targets and {"home_goals", "away_goals"}.issubset(work.columns):
        played_mask &= work["home_goals"].notna() & work["away_goals"].notna()
        if "result" in work.columns:
            played_mask &= work["result"].isin(["H", "D", "A"])
    played_mask &= work["_dt_sort"].notna()

    played = (
        work[played_mask]
        .sort_values(["_dt_sort", "match_id"])
        .drop(columns=["_dt_sort"])
        .reset_index(drop=True)
    )
    upcoming = (
        work[~played_mask]
        .sort_values(["_dt_sort", "match_id"], na_position="last")
        .drop(columns=["_dt_sort"])
        .reset_index(drop=True)
    )
    return played, upcoming


def _read_csv_safe(path: Path) -> pd.DataFrame:
    return pd.read_csv(path) if path.exists() else pd.DataFrame()


def _read_json_safe(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


class DataStore:
    def __init__(self) -> None:
        raw_matches = pd.read_csv(CLEAN_DIR / "matches.csv", low_memory=False)
        self.matches, self.upcoming_matches = _split_played_upcoming(raw_matches, require_targets=True)

        raw_features = pd.read_csv(CLEAN_DIR / "master_features.csv", low_memory=False)
        self.master_features, self.upcoming_features = _split_played_upcoming(raw_features, require_targets=False)

        self.predictions_test = _read_csv_safe(MODELING_DIR / "predictions_test.csv")
        self.test_metrics = _read_csv_safe(MODELING_DIR / "test_metrics.csv")
        self.hypothesis_tests = _read_csv_safe(MODELING_DIR / "hypothesis_tests.csv")

        self.run_info = _read_json_safe(MODELING_DIR / "run_info.json")
        self.qa_report = _read_json_safe(CLEAN_DIR / "qa_report.json")

        self.model_bundle = joblib.load(MODELING_DIR / "final_models.joblib")

        self.node_metrics_alltime = _read_csv_safe(LINK_DIR / "node_metrics_alltime.csv")
        self.edges_alltime = _read_csv_safe(LINK_DIR / "edges_alltime.csv")
        self.node_metrics_by_season = _read_csv_safe(LINK_DIR / "node_metrics_by_season.csv")
        self.notable_pairs = _read_csv_safe(LINK_DIR / "notable_pairs.csv")
        self.link_eval_summary = _read_csv_safe(LINK_DIR / "evaluation_summary.csv")
        self.network_summary = _read_json_safe(LINK_DIR / "network_summary.json")

        self.seasons: list[str] = sorted(self.matches["season"].dropna().unique().tolist(), reverse=True)
        self.latest_season: str = self.seasons[0] if self.seasons else ""
        self.first_season: str = self.seasons[-1] if self.seasons else ""
        self.latest_season_matches: int = (
            int((self.matches["season"] == self.latest_season).sum()) if self.latest_season else 0
        )
        self.n_test_matches: int = len(self.predictions_test)

        self.season_teams: dict[str, list[str]] = {}
        for s in self.seasons:
            sub = self.matches[self.matches["season"] == s]
            ts = sorted(set(sub["home_team"].dropna()) | set(sub["away_team"].dropna()))
            self.season_teams[s] = ts

        self.latest_teams: set[str] = set(self.season_teams.get(self.latest_season, []))
        self.all_teams: list[str] = sorted(
            set(self.matches["home_team"].dropna()) | set(self.matches["away_team"].dropna())
        )

        sig = _compute_data_signature()
        self.version: str = hashlib.sha256(str(sig).encode("utf-8")).hexdigest()[:12]
        self.loaded_at: str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        max_mtime = max((p.stat().st_mtime for p in _watched_files() if p.exists()), default=0.0)
        self.data_mtime: str = (
            datetime.fromtimestamp(max_mtime).strftime("%Y-%m-%d %H:%M:%S")
            if max_mtime > 0
            else self.loaded_at
        )

        # Precompute lookup of team_name -> club_id from both home and away sides
        for col_id, col_name in (("home_club_id", "home_team"), ("away_club_id", "away_team")):
            if {col_id, col_name}.issubset(self.matches.columns):
                for row in self.matches[[col_id, col_name]].dropna().drop_duplicates().itertuples():
                    NAME_TO_CLUB_ID.setdefault(str(getattr(row, col_name)), str(getattr(row, col_id)))


_STORE_LOCK = threading.Lock()
_REFRESH_LOCK = threading.Lock()
_STORE_INSTANCE: DataStore | None = None
_STORE_SIGNATURE: tuple[tuple[str, float, int], ...] | None = None
_LAST_SIG_CHECK_AT: float = 0.0
_SYNCING: bool = False
_SIG_CHECK_TTL_SEC = 3.0


def set_syncing(val: bool) -> None:
    global _SYNCING
    _SYNCING = val


def is_syncing() -> bool:
    return _SYNCING


def _load_consistent_store() -> tuple[DataStore, tuple[tuple[str, float, int], ...]]:
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            sig_before = _compute_data_signature()
            inst = DataStore()
            sig_after = _compute_data_signature()
            if sig_before == sig_after:
                return inst, sig_after
            logger.warning("Data files changed mid-load (attempt %d), retrying...", attempt + 1)
        except Exception as exc:
            last_exc = exc
            logger.warning("Store load failed (attempt %d): %s", attempt + 1, exc)
        time.sleep(0.15)
    if last_exc is not None:
        raise last_exc
    return DataStore(), _compute_data_signature()


def get_store() -> DataStore:
    global _STORE_INSTANCE, _STORE_SIGNATURE, _LAST_SIG_CHECK_AT
    now = time.monotonic()
    if _STORE_INSTANCE is not None and (now - _LAST_SIG_CHECK_AT) < _SIG_CHECK_TTL_SEC:
        return _STORE_INSTANCE

    sig = _compute_data_signature()
    if _STORE_INSTANCE is not None and _STORE_SIGNATURE == sig:
        _LAST_SIG_CHECK_AT = now
        return _STORE_INSTANCE

    with _STORE_LOCK:
        now = time.monotonic()
        sig = _compute_data_signature()
        if _STORE_INSTANCE is not None and _STORE_SIGNATURE == sig:
            _LAST_SIG_CHECK_AT = now
            return _STORE_INSTANCE
        try:
            inst, loaded_sig = _load_consistent_store()
            _STORE_INSTANCE = inst
            _STORE_SIGNATURE = loaded_sig
            _LAST_SIG_CHECK_AT = time.monotonic()
        except Exception as exc:
            if _STORE_INSTANCE is not None:
                logger.error("Failed to auto-reload store, keeping previous stable cache: %s", exc)
                _LAST_SIG_CHECK_AT = time.monotonic()
                return _STORE_INSTANCE
            raise
        return _STORE_INSTANCE


def reload_store() -> DataStore:
    global _STORE_INSTANCE, _STORE_SIGNATURE, _LAST_SIG_CHECK_AT
    with _STORE_LOCK:
        inst, loaded_sig = _load_consistent_store()
        _STORE_INSTANCE = inst
        _STORE_SIGNATURE = loaded_sig
        _LAST_SIG_CHECK_AT = time.monotonic()
        return _STORE_INSTANCE
