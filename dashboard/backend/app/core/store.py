"""Singleton cached DataStore loading clean CSVs, Link Analysis outputs, and trained joblib bundle."""
from __future__ import annotations

import json
import math
from functools import lru_cache
from typing import Any

import joblib
import pandas as pd

# Import modeling classes BEFORE joblib.load so custom transformers like ClipPercentile resolve
from modeling.preprocessing import ClipPercentile  # noqa: F401
from modeling.poisson_dc import matrix_to_hda, predict_lams, score_matrix  # noqa: F401
from modeling.models import proba_HDA  # noqa: F401

from .config import CLEAN_DIR, LINK_DIR, MODELING_DIR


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
    if team_or_id in CLUB_META:
        return {"club_id": team_or_id, **CLUB_META[team_or_id]}
    cid = NAME_TO_CLUB_ID.get(team_or_id)
    if cid:
        return {"club_id": cid, **CLUB_META[cid]}
    short = team_or_id[:3].upper()
    return {"club_id": short, "name": team_or_id, "short": short, "logo_slug": None}


class DataStore:
    def __init__(self) -> None:
        self.matches = pd.read_csv(CLEAN_DIR / "matches.csv", low_memory=False)
        self.matches["date"] = self.matches["date"].astype(str)
        self.matches = self.matches.sort_values(["date", "match_id"]).reset_index(drop=True)

        self.master_features = pd.read_csv(CLEAN_DIR / "master_features.csv", low_memory=False)
        self.master_features["date"] = self.master_features["date"].astype(str)
        self.master_features = self.master_features.sort_values(["date", "match_id"]).reset_index(drop=True)

        self.predictions_test = pd.read_csv(MODELING_DIR / "predictions_test.csv")
        self.test_metrics = pd.read_csv(MODELING_DIR / "test_metrics.csv")
        self.hypothesis_tests = pd.read_csv(MODELING_DIR / "hypothesis_tests.csv")

        with open(MODELING_DIR / "run_info.json", encoding="utf-8") as f:
            self.run_info = json.load(f)
        with open(CLEAN_DIR / "qa_report.json", encoding="utf-8") as f:
            self.qa_report = json.load(f)

        self.model_bundle = joblib.load(MODELING_DIR / "final_models.joblib")

        self.node_metrics_alltime = pd.read_csv(LINK_DIR / "node_metrics_alltime.csv")
        self.edges_alltime = pd.read_csv(LINK_DIR / "edges_alltime.csv")
        self.node_metrics_by_season = pd.read_csv(LINK_DIR / "node_metrics_by_season.csv")
        notable_path = LINK_DIR / "notable_pairs.csv"
        self.notable_pairs = (
            pd.read_csv(notable_path) if notable_path.exists() else pd.DataFrame()
        )
        self.link_eval_summary = pd.read_csv(LINK_DIR / "evaluation_summary.csv")
        with open(LINK_DIR / "network_summary.json", encoding="utf-8") as f:
            self.network_summary = json.load(f)

        self.seasons: list[str] = sorted(self.matches["season"].dropna().unique().tolist(), reverse=True)
        self.latest_season: str = self.seasons[0]
        self.all_teams: list[str] = sorted(self.matches["home_team"].dropna().unique().tolist())

        # Precompute lookup of team_name -> club_id from data as well
        for row in self.matches[["home_club_id", "home_team"]].drop_duplicates().itertuples():
            NAME_TO_CLUB_ID.setdefault(str(row.home_team), str(row.home_club_id))


@lru_cache(maxsize=1)
def get_store() -> DataStore:
    return DataStore()
