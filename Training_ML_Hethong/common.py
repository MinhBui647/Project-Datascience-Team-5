"""Shared pieces of the system training: data loading, the team x match long table, splits, metrics, weights.

Definitions follow Readiness/readiness_modules.py, so every module is trained on exactly the
data the readiness gate validated.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

import readiness_gate as rg

SEED = 42
LABELS = ["H", "D", "A"]


def season_start(season: pd.Series) -> pd.Series:
    return season.astype(str).str[:4].astype(int)


def label_season(year: int) -> str:
    return f"{year}/{str(year + 1)[-2:]}"


def readiness_config() -> dict:
    f = rg.PROJECT / "Readiness" / "config" / "readiness.json"
    return json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}


@dataclass
class Data:
    matches: pd.DataFrame
    features: pd.DataFrame
    current_season: str
    players: pd.DataFrame | None = None
    extra: dict = field(default_factory=dict)


def load_data() -> Data:
    m = pd.read_csv(rg.DATA_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(rg.DATA_DIR / "features.csv", low_memory=False)
    for d in (m, f):
        d["ss"] = season_start(d.season)
    pm_file = rg.DATA_DIR / "player_matches.csv"
    players = pd.read_csv(pm_file, low_memory=False) if pm_file.exists() else None
    av_file = rg.DATA_DIR / "player_availability.csv"
    extra = {"availability": pd.read_csv(av_file, low_memory=False) if av_file.exists() else None}
    return Data(m, f, str(m.season.max()), players, extra)


def team_matches(m: pd.DataFrame, f: pd.DataFrame, style_bases: list[str]) -> pd.DataFrame:
    """Played matches seen from each team (same as readiness_modules.team_matches)."""
    played = m[m.status.eq("played")].merge(f[["match_id", "home_elo", "away_elo"]], on="match_id", how="left")
    parts = []
    for side, opp in (("home", "away"), ("away", "home")):
        g = pd.DataFrame({
            "match_id": played.match_id, "season": played.season, "date": pd.to_datetime(played.date),
            "team": played[f"{side}_team"], "club_id": played[f"{side}_club_id"], "opp": played[f"{opp}_team"],
            "is_home": side == "home", "gf": played[f"{side}_goals"], "ga": played[f"{opp}_goals"],
            "elo": played[f"{side}_elo"], "opp_elo": played[f"{opp}_elo"],
            "xg": played.get(f"{side}_xg"), "xga": played.get(f"{opp}_xg"),
            "fm_xg": played.get(f"{side}_fm_xg"), "fm_xga": played.get(f"{opp}_fm_xg"),
            "sot": played.get(f"{side}_shots_on_target"), "sot_a": played.get(f"{opp}_shots_on_target"),
            "bc": played.get(f"{side}_big_chances"), "bc_a": played.get(f"{opp}_big_chances"),
        })
        for b in style_bases:
            g[f"st_{b}"] = played[f"{side}_{b}"] if f"{side}_{b}" in played else np.nan
        parts.append(g)
    tm = pd.concat(parts, ignore_index=True)
    tm["pts"] = np.select([tm.gf > tm.ga, tm.gf == tm.ga], [3, 1], 0)
    tm["ss"] = season_start(tm.season)
    return tm.sort_values(["team", "date"]).reset_index(drop=True)


def next_elo(f: pd.DataFrame) -> pd.Series:
    """Elo of every club right now = Elo before its next (upcoming) match, by team name."""
    up = f[f.status.eq("upcoming")].sort_values("date")
    rows = pd.concat([up[["date", "home_team", "home_elo"]].set_axis(["date", "team", "elo"], axis=1),
                      up[["date", "away_team", "away_elo"]].set_axis(["date", "team", "elo"], axis=1)])
    return rows.sort_values("date").drop_duplicates("team").set_index("team").elo


# ---------------------------------------------------------------- metrics
def r2(y, p) -> float:
    y, p = np.asarray(y, float), np.asarray(p, float)
    return float(1 - ((y - p) ** 2).sum() / ((y - y.mean()) ** 2).sum())


def metric_rows(module: str, model: str, values: dict, n: int, note: str = "") -> list[dict]:
    """Long format of test_metrics.csv: one row per (module, model, metric)."""
    return [{"module": module, "model": model, "metric": k, "value": float(v) if v is not None else np.nan,
             "n": n, "note": note} for k, v in values.items()]


def linear_weights(pipe_or_model, feats: list[str], module: str, model: str, target: str = "") -> pd.DataFrame:
    """Readable weights of a (scaler +) linear model: standardized coefficient, raw-unit coefficient, intercept."""
    from sklearn.pipeline import Pipeline
    est, scaler = pipe_or_model, None
    if isinstance(pipe_or_model, Pipeline):
        est = pipe_or_model.steps[-1][1]
        scaler = pipe_or_model.named_steps.get("sc")
    coef = np.atleast_2d(est.coef_)
    intercept = np.atleast_1d(est.intercept_)
    classes = list(getattr(est, "classes_", [target or "y"]))
    if coef.shape[0] == 1 and len(classes) == 2:
        classes = [classes[1]]
    rows = []
    for k, cls in enumerate(classes[:coef.shape[0]]):
        for j, feat in enumerate(feats):
            scale = scaler.scale_[j] if scaler is not None else 1.0
            mean = scaler.mean_[j] if scaler is not None else 0.0
            rows.append({"module": module, "model": model, "target": str(cls), "feature": feat,
                         "coef_standardized": float(coef[k, j]), "coef_raw_unit": float(coef[k, j] / scale),
                         "feature_mean": float(mean), "feature_scale": float(scale)})
        rows.append({"module": module, "model": model, "target": str(cls), "feature": "(intercept)",
                     "coef_standardized": float(intercept[k]), "coef_raw_unit": np.nan,
                     "feature_mean": np.nan, "feature_scale": np.nan})
    return pd.DataFrame(rows)


@dataclass
class ModuleResult:
    """What every module's train() hands back to train.py."""
    name: str
    model: object
    features: dict
    hyperparameters: dict
    metrics: list[dict]
    weights: pd.DataFrame
    training_data: pd.DataFrame
    test_predictions: pd.DataFrame | None = None
    by_train_start: pd.DataFrame | None = None
    notes: list[str] = field(default_factory=list)
    extra: dict = field(default_factory=dict)
