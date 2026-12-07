"""TV6 · Phòng phân tích trước trận (pre-match analyst room).

Builds the eight analyst panels for one fixture. Design rules:

* Point-in-time: every statistic uses only matches played strictly BEFORE the match date
  (``cutoff``). The same code therefore works for a past match ("Kiểm chứng" mode).
* Data sources, in order of preference:
    - ``clean/matches.csv`` (HF dataset, already used by the rest of the dashboard): per-match xG,
      shots, big chances, half-time score, fouls, cards, referee, managers, formations.
    - ``Training_ML_Hethong/models/training_data/match.csv`` (committed in git): results only.
  Panels that need columns missing from the available file report ``available = False`` with a
  reason instead of failing.
* No betting odds or betting markets are read or produced here.

This module is self-contained (it does not import ``core.store``) so it adds no coupling to the
shared DataStore and can be reviewed/merged independently.
"""
from __future__ import annotations

import logging
import math
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ..core.config import CLEAN_DIR, SYSTEM_MODELS_DIR, SYSTEM_OUTPUTS_DIR
from ..schemas.tv6 import (
    Tv6AbsencePanel,
    Tv6AbsentPlayer,
    Tv6ActualPanel,
    Tv6ActualStat,
    Tv6ChanceMetric,
    Tv6ChancesPanel,
    Tv6DataSources,
    Tv6DisciplinePanel,
    Tv6Fixture,
    Tv6FixturesResponse,
    Tv6FormationMatchup,
    Tv6FormMatch,
    Tv6FormPanel,
    Tv6H2HMeeting,
    Tv6H2HPanel,
    Tv6HalftimePanel,
    Tv6HalftimeRow,
    Tv6MatchContext,
    Tv6PanelStatus,
    Tv6PrematchResponse,
    Tv6RecentMatch,
    Tv6RefereeProfile,
    Tv6RestBucket,
    Tv6RestPanel,
    Tv6TeamAbsence,
    Tv6TeamDiscipline,
    Tv6TeamForm,
    Tv6TeamHalftime,
    Tv6TeamRest,
)

logger = logging.getLogger(__name__)

TRAINING_DIR = SYSTEM_MODELS_DIR / "training_data"

FORM_WINDOW = 10
CHANCE_WINDOW = 10
DISCIPLINE_WINDOW = 10
ABSENCE_WINDOW = 5

# Per-side metrics read from matches.csv as ``home_<base>`` / ``away_<base>``.
SIDE_METRICS = [
    "xg", "fm_xg", "fm_xg_open_play", "fm_xg_set_play", "fm_xgot",
    "shots", "shots_on_target", "shots_inside_box", "big_chances", "touches_opp_box",
    "fouls", "yellow_cards", "red_cards", "corners", "possession",
]

CHANCE_METRICS: list[tuple[str, str]] = [
    ("xg_any", "xG"),
    ("fm_xg_open_play", "xG bóng sống"),
    ("fm_xg_set_play", "xG bóng chết"),
    ("shots_inside_box", "Sút trong vòng cấm"),
    ("big_chances", "Cơ hội lớn"),
    ("touches_opp_box", "Chạm bóng vòng cấm đối phương"),
    ("shots_on_target", "Sút trúng đích"),
]

REST_BUCKETS: list[tuple[str, str, float, float]] = [
    ("away3", "Khách nghỉ hơn ≥ 3 ngày", -math.inf, -3),
    ("away1", "Khách nghỉ hơn 1–2 ngày", -2, -1),
    ("equal", "Nghỉ bằng nhau", 0, 0),
    ("home1", "Nhà nghỉ hơn 1–2 ngày", 1, 2),
    ("home3", "Nhà nghỉ hơn ≥ 3 ngày", 3, math.inf),
]


# ---------------------------------------------------------------- helpers
def _f(val: Any, digits: int = 3) -> float | None:
    try:
        x = float(val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(x):
        return None
    return round(x, digits)


def _i(val: Any) -> int | None:
    x = _f(val, 6)
    return None if x is None else int(round(x))


def _s(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, float) and not math.isfinite(val):
        return None
    text = str(val).strip()
    return text if text and text.lower() not in {"nan", "none", "nat"} else None


def _d(ts: Any) -> str | None:
    if ts is None or pd.isna(ts):
        return None
    return pd.Timestamp(ts).strftime("%Y-%m-%d")


def _read_csv(path: Path) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame()
    try:
        return pd.read_csv(path, low_memory=False)
    except Exception as exc:  # noqa: BLE001 - a broken optional file must not break the page
        logger.warning("tv6: cannot read %s: %s", path, exc)
        return pd.DataFrame()


def _club_ids_from_match_id(match_id: str) -> tuple[str | None, str | None]:
    parts = str(match_id).split("_")
    if len(parts) >= 5:
        return parts[3], parts[4]
    return None, None


def _result_letter(gf: float, ga: float) -> str:
    return "W" if gf > ga else "D" if gf == ga else "L"


def _pct_rank(values: pd.Series, value: float | None) -> float | None:
    """Share of teams whose value is <= ``value`` (0..1)."""
    if value is None:
        return None
    v = values.dropna()
    if v.empty:
        return None
    return _f((v <= value + 1e-12).mean(), 3)


# ---------------------------------------------------------------- data loading
@dataclass
class _Data:
    played: pd.DataFrame
    upcoming: pd.DataFrame
    long: pd.DataFrame
    source: str
    source_file: str
    lineup_hist: pd.DataFrame
    availability: pd.DataFrame
    lineup_pred: pd.DataFrame
    predictions: pd.DataFrame
    style: pd.DataFrame
    has_ht: bool
    has_referee: bool
    has_manager: bool
    has_shape: bool
    xg_cols: list[str] = field(default_factory=list)
    team_club: dict[str, str] = field(default_factory=dict)


def _paths() -> dict[str, Path]:
    return {
        "clean_matches": CLEAN_DIR / "matches.csv",
        "clean_availability": CLEAN_DIR / "player_availability.csv",
        "clean_player_matches": CLEAN_DIR / "player_matches.csv",
        "repo_matches": TRAINING_DIR / "match.csv",
        "repo_lineup": TRAINING_DIR / "lineup.csv.gz",
        "repo_style": TRAINING_DIR / "style.csv",
        "lineup_pred": SYSTEM_OUTPUTS_DIR / "lineup_predictions.csv",
        "predictions": SYSTEM_OUTPUTS_DIR / "predictions.csv",
    }


def _signature() -> tuple:
    sig = []
    for key, path in sorted(_paths().items()):
        if path.exists():
            st = path.stat()
            sig.append((key, st.st_mtime_ns, st.st_size))
    return tuple(sig)


def _build_long(m: pd.DataFrame) -> pd.DataFrame:
    frames = []
    for side, opp in (("home", "away"), ("away", "home")):
        d = pd.DataFrame({
            "match_id": m["match_id"].values,
            "date": m["dt"].values,
            "season": m["season"].astype(str).values,
            "team": m[f"{side}_team"].values,
            "opp": m[f"{opp}_team"].values,
            "venue": "H" if side == "home" else "A",
            "gf": m[f"{side}_goals"].astype(float).values,
            "ga": m[f"{opp}_goals"].astype(float).values,
        })
        if {"ht_home_goals", "ht_away_goals"}.issubset(m.columns):
            d["ht_gf"] = pd.to_numeric(m[f"ht_{side}_goals"], errors="coerce").values
            d["ht_ga"] = pd.to_numeric(m[f"ht_{opp}_goals"], errors="coerce").values
        for base in SIDE_METRICS:
            if f"{side}_{base}" in m.columns and f"{opp}_{base}" in m.columns:
                d[f"{base}_for"] = pd.to_numeric(m[f"{side}_{base}"], errors="coerce").values
                d[f"{base}_against"] = pd.to_numeric(m[f"{opp}_{base}"], errors="coerce").values
        for col in ("manager", "formation_shape"):
            if {f"{side}_{col}", f"{opp}_{col}"}.issubset(m.columns):
                d[col] = m[f"{side}_{col}"].values
                d[f"opp_{col}"] = m[f"{opp}_{col}"].values
        if "referee" in m.columns:
            d["referee"] = m["referee"].values
        frames.append(d)
    t = pd.concat(frames, ignore_index=True)
    # Unified xG: Understat first, FotMob when Understat is missing.
    for suffix in ("for", "against"):
        und = t.get(f"xg_{suffix}")
        fm = t.get(f"fm_xg_{suffix}")
        if und is not None and fm is not None:
            t[f"xg_any_{suffix}"] = und.fillna(fm)
        elif und is not None:
            t[f"xg_any_{suffix}"] = und
        elif fm is not None:
            t[f"xg_any_{suffix}"] = fm
    t["pts"] = np.select([t["gf"] > t["ga"], t["gf"] == t["ga"]], [3, 1], 0)
    t["res"] = np.select([t["gf"] > t["ga"], t["gf"] == t["ga"]], ["W", "D"], "L")
    return t.replace([np.inf, -np.inf], np.nan).sort_values(["date", "match_id"]).reset_index(drop=True)


def _load() -> _Data:
    p = _paths()
    if p["clean_matches"].exists():
        raw = _read_csv(p["clean_matches"])
        source, source_file = "clean", "clean/matches.csv"
    else:
        raw = _read_csv(p["repo_matches"])
        source, source_file = "repo", "Training_ML_Hethong/models/training_data/match.csv"
    if raw.empty or not {"match_id", "date", "home_team", "away_team"}.issubset(raw.columns):
        raise FileNotFoundError("Không tìm thấy dữ liệu trận đấu (clean/matches.csv hoặc training_data/match.csv).")

    raw["dt"] = pd.to_datetime(raw["date"], errors="coerce")
    raw["season"] = raw.get("season", pd.Series(index=raw.index, dtype=object)).astype(str)
    for goal_col in ("home_goals", "away_goals"):
        raw[goal_col] = pd.to_numeric(raw.get(goal_col, pd.Series(index=raw.index, dtype=float)), errors="coerce").replace([np.inf, -np.inf], np.nan)
    goals_ok = raw["home_goals"].notna() & raw["away_goals"].notna()
    status_ok = (raw["status"].astype(str).str.lower().eq("played") if "status" in raw.columns
                 else pd.Series(True, index=raw.index))
    played_mask = goals_ok & status_ok & raw["dt"].notna()
    played = raw[played_mask].sort_values(["dt", "match_id"]).reset_index(drop=True)
    upcoming = raw[~played_mask & raw["dt"].notna()].sort_values(["dt", "match_id"]).reset_index(drop=True)

    long = _build_long(played)

    team_club: dict[str, str] = {}
    for mid, h, a in played[["match_id", "home_team", "away_team"]].itertuples(index=False):
        hc, ac = _club_ids_from_match_id(mid)
        if hc:
            team_club[str(h)] = hc
        if ac:
            team_club[str(a)] = ac

    lineup_hist = _read_csv(p["clean_player_matches"])
    if lineup_hist.empty or "minutes" not in lineup_hist.columns:
        lineup_hist = _read_csv(p["repo_lineup"])
    if not lineup_hist.empty and {"date", "minutes", "name"}.issubset(lineup_hist.columns):
        lineup_hist["dt"] = pd.to_datetime(lineup_hist["date"], errors="coerce")
        lineup_hist["minutes"] = pd.to_numeric(lineup_hist["minutes"], errors="coerce").fillna(0)
        lineup_hist["starts"] = pd.to_numeric(lineup_hist.get("starts"), errors="coerce")
        lineup_hist["_name"] = lineup_hist["name"].astype(str).str.strip().str.lower()
    else:
        lineup_hist = pd.DataFrame()

    def has(col: str) -> bool:
        return col in played.columns and played[col].notna().any()

    return _Data(
        played=played,
        upcoming=upcoming,
        long=long,
        source=source,
        source_file=source_file,
        lineup_hist=lineup_hist,
        availability=_read_csv(p["clean_availability"]),
        lineup_pred=_read_csv(p["lineup_pred"]),
        predictions=_read_csv(p["predictions"]),
        style=_read_csv(p["repo_style"]),
        has_ht=has("ht_home_goals") and has("ht_away_goals"),
        has_referee=has("referee"),
        has_manager=has("home_manager"),
        has_shape=has("home_formation_shape"),
        xg_cols=[c for c in ("xg_any_for", "xg_any_against") if c in long.columns],
        team_club=team_club,
    )


_cache_lock = threading.Lock()
_cache: dict[str, Any] = {"sig": None, "data": None}


def _get_data() -> _Data:
    sig = _signature()
    with _cache_lock:
        if _cache["data"] is None or _cache["sig"] != sig:
            _cache["data"] = _load()
            _cache["sig"] = sig
        return _cache["data"]


def _data_sources(data: _Data) -> Tv6DataSources:
    notes: list[str] = []
    if data.source == "repo":
        notes.append(
            "Đang dùng training_data/match.csv trong repo (chỉ có kết quả và tỷ số). "
            "Tải clean/matches.csv từ Hugging Face để mở các bảng xG, cơ hội, hiệp 1, kỷ luật, HLV và sơ đồ."
        )
    if data.availability.empty:
        notes.append("Danh sách vắng mặt lấy từ Training_ML_Hethong/outputs/lineup_predictions.csv (chỉ trận sắp đá).")
    notes.append("Lịch và thể lực chỉ tính các trận Premier League; dữ liệu không có cúp quốc nội và cúp châu Âu.")
    last = data.played["dt"].max() if not data.played.empty else None
    return Tv6DataSources(
        matches_source=data.source,  # type: ignore[arg-type]
        matches_file=data.source_file,
        has_clean_matches=data.source == "clean",
        has_clean_availability=not data.availability.empty,
        has_lineup_history=not data.lineup_hist.empty,
        last_played_date=_d(last),
        notes=notes,
    )


# ---------------------------------------------------------------- fixtures
def _upcoming_fixtures(data: _Data) -> pd.DataFrame:
    last = data.played["dt"].max() if not data.played.empty else pd.Timestamp.min
    parts = []
    if not data.predictions.empty and {"match_id", "date", "home_team", "away_team"}.issubset(data.predictions.columns):
        pr = data.predictions[["match_id", "date", "home_team", "away_team"]].copy()
        pr["season"] = data.predictions.get("season")
        parts.append(pr)
    if not data.upcoming.empty:
        up = data.upcoming[["match_id", "date", "home_team", "away_team", "season"]].copy()
        parts.append(up)
    if not parts:
        return pd.DataFrame(columns=["match_id", "date", "home_team", "away_team", "season", "dt"])
    fx = pd.concat(parts, ignore_index=True).drop_duplicates("match_id", keep="last")
    fx["dt"] = pd.to_datetime(fx["date"], errors="coerce")
    played_ids = set(data.played["match_id"])
    # Explicit unplayed fixtures remain resolvable even when their scheduled
    # date precedes the most recent played match (postponed/overdue fixtures).
    explicit_upcoming = set(data.upcoming["match_id"]) if not data.upcoming.empty else set()
    fx = fx[fx["dt"].notna() & ((fx["dt"] >= last) | fx["match_id"].isin(explicit_upcoming)) & ~fx["match_id"].isin(played_ids)]
    return fx.sort_values(["dt", "match_id"]).reset_index(drop=True)


def get_tv6_fixtures() -> Tv6FixturesResponse:
    data = _get_data()
    fx = _upcoming_fixtures(data).head(80)
    upcoming = [
        Tv6Fixture(match_id=str(r.match_id), date=_d(r.dt) or "", season=_s(r.season),
                   home_team=str(r.home_team), away_team=str(r.away_team), status="upcoming")
        for r in fx.itertuples(index=False)
    ]
    recent = data.played.tail(120).iloc[::-1]
    recent_played = [
        Tv6Fixture(match_id=str(r.match_id), date=_d(r.dt) or "", season=_s(r.season),
                   home_team=str(r.home_team), away_team=str(r.away_team), status="played",
                   score=f"{int(r.home_goals)}-{int(r.away_goals)}")
        for r in recent.itertuples(index=False)
    ]
    latest_season = data.played["season"].iloc[-1] if not data.played.empty else None
    teams = set(data.played.loc[data.played["season"] == latest_season, "home_team"]) | set(
        data.played.loc[data.played["season"] == latest_season, "away_team"])
    teams |= set(fx["home_team"]) | set(fx["away_team"])
    return Tv6FixturesResponse(
        upcoming=upcoming,
        recent_played=recent_played,
        teams=sorted(str(t) for t in teams),
        data_sources=_data_sources(data),
    )


# ---------------------------------------------------------------- match resolution
@dataclass
class _Ctx:
    mode: str
    home: str
    away: str
    cutoff: pd.Timestamp
    date: pd.Timestamp | None
    season: str | None
    match_id: str | None
    played_row: pd.Series | None
    fixture_row: pd.Series | None


def _resolve(data: _Data, match_id: str | None, home: str | None, away: str | None) -> _Ctx:
    fx = _upcoming_fixtures(data)
    if match_id:
        hit = data.played[data.played["match_id"] == match_id]
        if not hit.empty:
            r = hit.iloc[-1]
            return _Ctx("verify", str(r.home_team), str(r.away_team), r["dt"], r["dt"],
                        _s(r.season), match_id, r, r)
        hit = fx[fx["match_id"] == match_id]
        if hit.empty:
            raise ValueError(f"Không tìm thấy trận {match_id}.")
        r = hit.iloc[0]
        fixture_row = _fixture_row(data, match_id)
        return _Ctx("upcoming", str(r.home_team), str(r.away_team), r["dt"], r["dt"],
                    _s(r.season), match_id, None, fixture_row)

    if not home or not away:
        raise ValueError("Cần chọn một trận (match_id) hoặc cả đội nhà và đội khách.")
    known = set(data.long["team"])
    for t in (home, away):
        if t not in known:
            raise ValueError(f"Không có dữ liệu cho đội '{t}'.")
    if home == away:
        raise ValueError("Đội nhà và đội khách phải khác nhau.")
    hit = fx[(fx["home_team"] == home) & (fx["away_team"] == away)]
    if not hit.empty:
        r = hit.iloc[0]
        return _Ctx("upcoming", home, away, r["dt"], r["dt"], _s(r.season), str(r.match_id),
                    None, _fixture_row(data, str(r.match_id)))
    last = data.played["dt"].max()
    season = str(data.played["season"].iloc[-1]) if not data.played.empty else None
    return _Ctx("pair", home, away, last + pd.Timedelta(days=1), None, season, None, None, None)


def _fixture_row(data: _Data, match_id: str) -> pd.Series | None:
    hit = data.upcoming[data.upcoming["match_id"] == match_id] if not data.upcoming.empty else data.upcoming
    return None if hit is None or hit.empty else hit.iloc[0]


def _before(data: _Data, ctx: _Ctx) -> pd.DataFrame:
    return data.long[data.long["date"] < ctx.cutoff]


def _season_of_cutoff(lb: pd.DataFrame, ctx: _Ctx) -> str | None:
    if ctx.season and (lb["season"] == ctx.season).any():
        return ctx.season
    return str(lb["season"].iloc[-1]) if not lb.empty else None


# ---------------------------------------------------------------- Bảng 1
def _team_form(lb: pd.DataFrame, team: str, has_xg: bool) -> Tv6TeamForm:
    w = lb[lb["team"] == team].tail(FORM_WINDOW)
    matches = []
    for r in w.itertuples(index=False):
        matches.append(Tv6FormMatch(
            date=_d(r.date) or "", opponent=str(r.opp), venue=r.venue, gf=int(r.gf), ga=int(r.ga),
            xg=_f(getattr(r, "xg_any_for", None), 2) if has_xg else None,
            xga=_f(getattr(r, "xg_any_against", None), 2) if has_xg else None,
            result=r.res,
        ))
    gf, ga = int(w["gf"].sum()), int(w["ga"].sum())
    n_xg, xg_for, xg_against, fin, dfn = 0, None, None, None, None
    if has_xg:
        wx = w.dropna(subset=["xg_any_for", "xg_any_against"])
        n_xg = len(wx)
        if n_xg:
            xg_for, xg_against = _f(wx["xg_any_for"].sum(), 2), _f(wx["xg_any_against"].sum(), 2)
            fin = _f(wx["gf"].sum() - wx["xg_any_for"].sum(), 2)
            dfn = _f(wx["ga"].sum() - wx["xg_any_against"].sum(), 2)
    verdict = _form_verdict(team, fin, dfn, n_xg, int(w["pts"].sum()), len(w))
    return Tv6TeamForm(team=team, matches=matches, points=int(w["pts"].sum()), goals_for=gf,
                       goals_against=ga, n_xg=n_xg, xg_for=xg_for, xg_against=xg_against,
                       finishing_delta=fin, defending_delta=dfn, verdict=verdict)


def _vi_1(v: float) -> str:
    return f"{v:.1f}".replace(".", ",")


def _form_verdict(team: str, fin: float | None, dfn: float | None, n_xg: int, pts: int, n: int) -> str:
    if n == 0:
        return "Chưa có trận nào trước thời điểm này."
    if fin is None or dfn is None or n_xg < 5:
        return f"{pts} điểm sau {n} trận. Chưa đủ dữ liệu xG để tách hiệu quả dứt điểm với chất lượng cơ hội."
    parts = []
    if fin >= 2.5:
        parts.append(f"ghi nhiều hơn xG {_vi_1(fin)} bàn (hiệu suất dứt điểm cao hơn kỳ vọng)")
    elif fin <= -2.5:
        parts.append(f"ghi ít hơn xG {_vi_1(abs(fin))} bàn (hiệu suất dứt điểm thấp hơn cơ hội tạo ra)")
    if dfn <= -2.5:
        parts.append(f"thủng lưới ít hơn xGA {_vi_1(abs(dfn))} bàn (có thể do cản phá tốt hoặc dao động dứt điểm đối thủ)")
    elif dfn >= 2.5:
        parts.append(f"thủng lưới nhiều hơn xGA {_vi_1(dfn)} bàn (số bàn thua vượt mức xGA đối thủ tạo ra)")
    if not parts:
        return f"{pts} điểm sau {n} trận. Bàn thắng và bàn thua gần sát mức kỳ vọng xG/xGA."
    return f"{pts} điểm sau {n} trận. Đội " + "; ".join(parts) + "."


def _form_panel(data: _Data, ctx: _Ctx, lb: pd.DataFrame) -> Tv6FormPanel:
    has_xg = bool(data.xg_cols) and lb.loc[lb["team"].isin([ctx.home, ctx.away])].tail(40)["xg_any_for"].notna().any()
    status = Tv6PanelStatus(
        available=True, source=data.source_file,
        reason=None if has_xg else "Không có xG theo trận trong nguồn hiện tại: chỉ hiển thị bàn thắng và bàn thua.",
    )
    return Tv6FormPanel(
        status=status, window=FORM_WINDOW, has_xg=bool(has_xg),
        xg_label="xG Understat (FotMob khi Understat thiếu)" if has_xg else None,
        home=_team_form(lb, ctx.home, bool(has_xg)), away=_team_form(lb, ctx.away, bool(has_xg)),
    )


# ---------------------------------------------------------------- Bảng 2
def _chances_panel(data: _Data, ctx: _Ctx, lb: pd.DataFrame) -> Tv6ChancesPanel:
    season = _season_of_cutoff(lb, ctx)
    avail = [(k, lbl) for k, lbl in CHANCE_METRICS if f"{k}_for" in lb.columns and f"{k}_against" in lb.columns]
    if data.source != "clean" or not avail:
        return Tv6ChancesPanel(status=Tv6PanelStatus(
            available=False, source=data.source_file,
            reason="Cần clean/matches.csv (xG, sút trong vòng cấm, cơ hội lớn theo từng trận)."),
            window=CHANCE_WINDOW, season=season)

    # Rank against the season's clubs, while each club's rolling window may
    # cross seasons. A hypothetical historical club is not part of this cohort.
    league_teams = sorted(set(lb.loc[lb["season"] == season, "team"]))
    if not data.upcoming.empty and "season" in data.upcoming:
        fixtures = data.upcoming[data.upcoming["season"] == season]
        league_teams = sorted(set(league_teams) | set(fixtures["home_team"]) | set(fixtures["away_team"]))
    recent = lb[lb["team"].isin(league_teams)].groupby("team", sort=False).tail(CHANCE_WINDOW)
    cols = [f"{k}_{s}" for k, _ in avail for s in ("for", "against")]
    counts = recent.groupby("team")[cols].count()
    means = recent.groupby("team")[cols].mean().where(counts >= 3)

    metrics: list[Tv6ChanceMetric] = []
    for key, label in avail:
        cf, ca = f"{key}_for", f"{key}_against"
        if means[cf].notna().sum() < 4:
            continue

        def raw_val(team: str, col: str) -> float | None:
            if team not in means.index:
                return None
            v = means.at[team, col]
            return float(v) if pd.notna(v) and math.isfinite(float(v)) else None

        hf_raw, ha_raw = raw_val(ctx.home, cf), raw_val(ctx.home, ca)
        af_raw, aa_raw = raw_val(ctx.away, cf), raw_val(ctx.away, ca)
        metrics.append(Tv6ChanceMetric(
            key=key, label=label,
            home_for=_f(hf_raw, 2), home_against=_f(ha_raw, 2),
            away_for=_f(af_raw, 2), away_against=_f(aa_raw, 2),
            league_avg=_f(means[cf].mean(), 2),
            home_for_pct=_pct_rank(means[cf], hf_raw), home_against_pct=_pct_rank(means[ca], ha_raw),
            away_for_pct=_pct_rank(means[cf], af_raw), away_against_pct=_pct_rank(means[ca], aa_raw),
        ))
    if not metrics:
        return Tv6ChancesPanel(status=Tv6PanelStatus(
            available=False, source=data.source_file,
            reason="Các trận gần đây chưa có số liệu cơ hội (FotMob/Understat)."),
            window=CHANCE_WINDOW, season=season)

    insights: list[str] = []
    for m in metrics:
        for att, dfn, f_pct, a_pct in ((ctx.home, ctx.away, m.home_for_pct, m.away_against_pct),
                                       (ctx.away, ctx.home, m.away_for_pct, m.home_against_pct)):
            if f_pct is None or a_pct is None:
                continue
            if f_pct >= 0.7 and a_pct >= 0.7:
                insights.append(f"{m.label}: {att} ở nhóm tạo nhiều nhất giải, {dfn} ở nhóm để đối thủ tạo nhiều nhất.")
            elif f_pct >= 0.7 and a_pct <= 0.3:
                insights.append(f"{m.label}: {att} tạo nhiều cơ hội gặp hàng thủ ít để đối thủ tạo cơ hội của {dfn}.")
            elif f_pct <= 0.3 and a_pct >= 0.7:
                insights.append(f"{m.label}: {att} tạo ít cơ hội nhưng {dfn} thuộc nhóm để đối thủ tạo nhiều nhất.")
    return Tv6ChancesPanel(
        status=Tv6PanelStatus(available=True, source=data.source_file),
        window=CHANCE_WINDOW, season=season, n_teams=len(means), metrics=metrics, insights=insights[:2],
    )


# ---------------------------------------------------------------- Bảng 3
_REASON_VI = {"injury": "chấn thương", "suspended": "treo giò", "other": "lý do khác"}


def _absent_from_clean(data: _Data, ctx: _Ctx) -> pd.DataFrame | None:
    av = data.availability
    if av.empty or ctx.match_id is None or "match_id" not in av.columns:
        return None
    rows = av[av["match_id"] == ctx.match_id]
    if rows.empty:
        return None
    out = pd.DataFrame({
        "club_id": rows.get("club_id"),
        "name": rows.get("fpl_name").fillna(rows.get("player")) if "fpl_name" in rows else rows.get("player"),
        "element": pd.to_numeric(rows.get("element"), errors="coerce"),
        "position": None,
        "reason": rows.get("reason_category").map(_REASON_VI).fillna("lý do khác") if "reason_category" in rows else "lý do khác",
        "status": np.where(rows.get("status").astype(str).str.lower().eq("doubtful"), "Doubtful", "Out"),
        "ws_rating": pd.to_numeric(rows.get("ws_rating"), errors="coerce"),
    })
    return out


def _absent_from_lineup_pred(data: _Data, ctx: _Ctx) -> pd.DataFrame | None:
    lp = data.lineup_pred
    if lp.empty or ctx.match_id is None or "availability" not in lp.columns:
        return None
    rows = lp[(lp["match_id"] == ctx.match_id) & (lp["availability"].astype(str) != "ok")]
    if rows.empty and not (lp["match_id"] == ctx.match_id).any():
        return None
    av = rows["availability"].astype(str)
    return pd.DataFrame({
        "club_id": rows["club_id"],
        "name": rows["name"],
        "element": pd.to_numeric(rows["element"], errors="coerce"),
        "position": rows.get("position"),
        "reason": av,
        "status": np.where(av.eq("bỏ ngỏ"), "Doubtful", "Out"),
        "ws_rating": np.nan,
    })


def _team_absence(data: _Data, ctx: _Ctx, team: str, absent: pd.DataFrame, season: str | None) -> Tv6TeamAbsence:
    club = data.team_club.get(team)
    rows = absent[absent["club_id"] == club]
    lh = data.lineup_hist
    window_n = 0
    w = s = pd.DataFrame()
    if not lh.empty and club:
        lc = lh[(lh["club_id"] == club) & (lh["dt"] < ctx.cutoff)]
        if season is not None and "season" in lc.columns and (lc["season"] == season).any():
            lc = lc[lc["season"] == season]
        elif not lc.empty:
            lc = lc[lc["season"] == lc["season"].max()] if "season" in lc.columns else lc
        order = lc.drop_duplicates("match_id").sort_values("dt")["match_id"]
        last_ids = list(order.tail(ABSENCE_WINDOW))
        window_n = len(last_ids)
        w, s = lc[lc["match_id"].isin(last_ids)], lc
    total5 = float(w["minutes"].sum()) if not w.empty else 0.0
    n_season = s["match_id"].nunique() if not s.empty else 0

    players: list[Tv6AbsentPlayer] = []
    lost = doubt = 0.0
    for r in rows.itertuples(index=False):
        pw = ps = pd.DataFrame()
        if not w.empty:
            key = None
            if r.element is not None and not pd.isna(r.element):
                key = s["element"] == r.element
            if key is None or not key.any():
                key = s["_name"] == str(r.name).strip().lower()
            ps = s[key]
            pw = w[w.index.isin(ps.index)]
        mins5 = float(pw["minutes"].sum()) if not pw.empty else 0.0
        position = _s(r.position) or (_s(ps["position"].iloc[-1]) if not ps.empty and "position" in ps else None)
        share5 = mins5 / (90.0 * window_n) if window_n else None
        if r.status == "Out":
            lost += mins5
        else:
            doubt += mins5
        players.append(Tv6AbsentPlayer(
            name=str(r.name), position=position, reason=str(r.reason), status=r.status,
            minutes_share5=_f(share5, 3),
            starts5=_i(pw["starts"].sum()) if not pw.empty and pw["starts"].notna().any() else (0 if window_n else None),
            minutes_share_season=_f(float(ps["minutes"].sum()) / (90.0 * n_season), 3) if n_season and not ps.empty else (0.0 if n_season else None),
            ws_rating=_f(r.ws_rating, 2),
        ))
    players.sort(key=lambda p: (p.status != "Out", -(p.minutes_share5 or 0), p.name))
    return Tv6TeamAbsence(
        team=team, players=players,
        n_out=sum(p.status == "Out" for p in players), n_doubtful=sum(p.status == "Doubtful" for p in players),
        lost_minutes_share=_f(lost / total5, 3) if total5 else None,
        doubtful_minutes_share=_f(doubt / total5, 3) if total5 else None,
        window_matches=window_n,
    )


def _absence_panel(data: _Data, ctx: _Ctx) -> Tv6AbsencePanel:
    absent, source = _absent_from_clean(data, ctx), "clean/player_availability.csv (WhoScored)"
    if absent is None:
        absent, source = _absent_from_lineup_pred(data, ctx), "Training_ML_Hethong/outputs/lineup_predictions.csv"
    if absent is None:
        reason = ("Chọn một trận cụ thể trong lịch thi đấu để xem danh sách vắng mặt."
                  if ctx.match_id is None else
                  "Trận này chưa có danh sách vắng mặt (dữ liệu chỉ có cho các trận mùa 2026/27 đã được thu thập).")
        return Tv6AbsencePanel(status=Tv6PanelStatus(available=False, reason=reason))
    season = ctx.season
    note = None if not data.lineup_hist.empty else "Không có lịch sử ra sân nên không tính được % phút thi đấu."
    return Tv6AbsencePanel(
        status=Tv6PanelStatus(available=True, source=source, reason=note),
        home=_team_absence(data, ctx, ctx.home, absent, season),
        away=_team_absence(data, ctx, ctx.away, absent, season),
    )


# ---------------------------------------------------------------- Bảng 4
def _rest_frame(lb: pd.DataFrame) -> pd.DataFrame:
    t = lb[["match_id", "date", "season", "team", "venue", "gf", "ga"]].copy()
    t["prev"] = t.groupby(["team", "season"])["date"].shift(1)
    t["rest"] = (t["date"] - t["prev"]).dt.days
    h = t[t["venue"] == "H"][["match_id", "rest", "gf", "ga"]].rename(columns={"rest": "home_rest"})
    a = t[t["venue"] == "A"][["match_id", "rest"]].rename(columns={"rest": "away_rest"})
    m = h.merge(a, on="match_id").dropna(subset=["home_rest", "away_rest"])
    m["diff"] = m["home_rest"] - m["away_rest"]
    return m


def _bucket_of(diff: float) -> str:
    for key, _, lo, hi in REST_BUCKETS:
        if lo <= diff <= hi:
            return key
    return "equal"


def _team_rest(lb: pd.DataFrame, team: str, match_date: pd.Timestamp | None) -> Tv6TeamRest:
    w = lb[lb["team"] == team]
    if w.empty:
        return Tv6TeamRest(team=team)
    last = w["date"].iloc[-1]
    recent = [
        Tv6RecentMatch(date=_d(r.date) or "", opponent=str(r.opp), venue=r.venue, result=r.res,
                       score=f"{int(r.gf)}-{int(r.ga)}")
        for r in w.tail(5).itertuples(index=False)
    ]
    if match_date is None:
        return Tv6TeamRest(team=team, last_match_date=_d(last), recent=recent)
    return Tv6TeamRest(
        team=team, last_match_date=_d(last), rest_days=int((match_date - last).days),
        matches_14d=int((w["date"] >= match_date - pd.Timedelta(days=14)).sum()),
        matches_21d=int((w["date"] >= match_date - pd.Timedelta(days=21)).sum()),
        recent=recent,
    )


def _rest_panel(data: _Data, ctx: _Ctx, lb: pd.DataFrame) -> Tv6RestPanel:
    rf = _rest_frame(lb)
    buckets: list[Tv6RestBucket] = []
    for key, label, lo, hi in REST_BUCKETS:
        g = rf[(rf["diff"] >= lo) & (rf["diff"] <= hi)]
        n = len(g)
        hw = (g["gf"] > g["ga"]).mean() if n else None
        dr = (g["gf"] == g["ga"]).mean() if n else None
        aw = (g["gf"] < g["ga"]).mean() if n else None
        ppg = (3 * (g["gf"] > g["ga"]) + (g["gf"] == g["ga"])).mean() if n else None
        buckets.append(Tv6RestBucket(key=key, label=label, n=n, home_win=_f(hw), draw=_f(dr),
                                     away_win=_f(aw), home_ppg=_f(ppg, 2)))
    home, away = _team_rest(lb, ctx.home, ctx.date), _team_rest(lb, ctx.away, ctx.date)
    diff = (home.rest_days - away.rest_days) if home.rest_days is not None and away.rest_days is not None else None
    return Tv6RestPanel(
        status=Tv6PanelStatus(
            available=True, source=data.source_file,
            reason=None if ctx.date is not None else "Cặp đấu này chưa có ngày thi đấu: chỉ hiển thị các trận gần nhất."),
        match_date=_d(ctx.date), home=home, away=away, rest_diff=diff,
        bucket_key=_bucket_of(diff) if diff is not None else None, buckets=buckets, league_n=len(rf),
        note="Chỉ tính trận Premier League trong cùng mùa (không có cúp quốc nội, cúp châu Âu, đội tuyển).",
    )


# ---------------------------------------------------------------- Bảng 5
def _latest_value(lb: pd.DataFrame, team: str, col: str, n: int = 1) -> str | None:
    if col not in lb.columns:
        return None
    w = lb[lb["team"] == team][col].dropna().astype(str).tail(n)
    if w.empty:
        return None
    return str(w.mode().iloc[-1]) if n > 1 else str(w.iloc[-1])


def _h2h_panel(data: _Data, ctx: _Ctx, lb: pd.DataFrame) -> Tv6H2HPanel:
    t = lb[(lb["team"] == ctx.home) & (lb["opp"] == ctx.away)]
    has_xg = "xg_any_for" in t.columns and t["xg_any_for"].notna().any()
    meetings = []
    for r in t.iloc[::-1].head(12).itertuples(index=False):
        is_home = r.venue == "H"
        meetings.append(Tv6H2HMeeting(
            date=_d(r.date) or "", season=_s(r.season),
            home_team=ctx.home if is_home else ctx.away, away_team=ctx.away if is_home else ctx.home,
            home_goals=int(r.gf if is_home else r.ga), away_goals=int(r.ga if is_home else r.gf),
            home_xg=_f(getattr(r, "xg_any_for" if is_home else "xg_any_against", None), 2) if has_xg else None,
            away_xg=_f(getattr(r, "xg_any_against" if is_home else "xg_any_for", None), 2) if has_xg else None,
            home_manager=_s(getattr(r, "manager" if is_home else "opp_manager", None)),
            away_manager=_s(getattr(r, "opp_manager" if is_home else "manager", None)),
            result=r.res,
        ))
    panel = Tv6H2HPanel(
        status=Tv6PanelStatus(available=True, source=data.source_file,
                              reason=None if len(t) else "Hai đội chưa gặp nhau ở Premier League trong dữ liệu."),
        n=len(t), wins=int((t["res"] == "W").sum()), draws=int((t["res"] == "D").sum()),
        losses=int((t["res"] == "L").sum()), goals_for=int(t["gf"].sum()), goals_against=int(t["ga"].sum()),
        meetings=meetings, has_xg=bool(has_xg),
    )

    # Managers (columns are pre-match information; fixture row may already name them).
    if data.has_manager:
        fr = ctx.fixture_row
        hm = _s(fr.get("home_manager")) if fr is not None else None
        am = _s(fr.get("away_manager")) if fr is not None else None
        hm = hm or _latest_value(lb, ctx.home, "manager")
        am = am or _latest_value(lb, ctx.away, "manager")
        panel.home_manager, panel.away_manager = hm, am
        if hm and am:
            mm = t[(t["manager"].astype(str) == hm) & (t["opp_manager"].astype(str) == am)]
            panel.manager_meetings = len(mm)
            panel.manager_wins = int((mm["res"] == "W").sum())
            panel.manager_draws = int((mm["res"] == "D").sum())
            panel.manager_losses = int((mm["res"] == "L").sum())
    else:
        panel.notes.append("Cần clean/matches.csv để xem HLV (từ 2012/13) và sơ đồ chiến thuật (từ 2013/14).")

    if data.has_shape:
        hs = _latest_value(lb, ctx.home, "formation_shape", 5)
        as_ = _latest_value(lb, ctx.away, "formation_shape", 5)
        if hs and as_:
            seasons = sorted(lb["season"].unique())[-5:]
            g = lb[lb["season"].isin(seasons) & (lb["formation_shape"].astype(str) == hs)
                   & (lb["opp_formation_shape"].astype(str) == as_)]
            if hs == as_ and "venue" in g.columns:
                g = g[g["venue"] == "H"]
            n = len(g)
            panel.formation = Tv6FormationMatchup(
                home_shape=hs, away_shape=as_, n=n,
                win=_f((g["res"] == "W").mean()) if n else None,
                draw=_f((g["res"] == "D").mean()) if n else None,
                loss=_f((g["res"] == "L").mean()) if n else None,
                ppg=_f(g["pts"].mean(), 2) if n else None,
                xg_for=_f(g["xg_any_for"].mean(), 2) if n and "xg_any_for" in g else None,
                xg_against=_f(g["xg_any_against"].mean(), 2) if n and "xg_any_against" in g else None,
                seasons=f"{seasons[0]}–{seasons[-1]}" if seasons else None,
            )
    return panel


# ---------------------------------------------------------------- Bảng 6
_HT_LABEL = {"lead": "Dẫn sau hiệp 1", "level": "Hòa sau hiệp 1", "trail": "Bị dẫn sau hiệp 1"}


def _ht_state(df: pd.DataFrame) -> pd.Series:
    return pd.Series(np.select([df["ht_gf"] > df["ht_ga"], df["ht_gf"] == df["ht_ga"]], ["lead", "level"], "trail"),
                     index=df.index)


def _halftime_panel(data: _Data, ctx: _Ctx, lb: pd.DataFrame) -> Tv6HalftimePanel:
    if not data.has_ht or "ht_gf" not in lb.columns:
        return Tv6HalftimePanel(status=Tv6PanelStatus(
            available=False, source=data.source_file, reason="Cần clean/matches.csv (tỷ số hiệp 1)."))
    seasons = sorted(lb["season"].unique())[-2:]
    pool = lb[lb["season"].isin(seasons)].dropna(subset=["ht_gf", "ht_ga"]).copy()
    if pool.empty:
        return Tv6HalftimePanel(status=Tv6PanelStatus(
            available=False, source=data.source_file,
            reason="Chưa có trận nào trước thời điểm này có dữ liệu tỷ số hiệp 1."))
    pool["state"] = _ht_state(pool)
    league = pool.groupby("state")["res"].value_counts(normalize=True).unstack(fill_value=0)

    def team_block(team: str) -> Tv6TeamHalftime:
        w = pool[pool["team"] == team]
        rows = []
        for st in ("lead", "level", "trail"):
            g = w[w["state"] == st]
            n = len(g)
            lg = league.loc[st] if st in league.index else pd.Series(dtype=float)
            rows.append(Tv6HalftimeRow(
                state=st, label=_HT_LABEL[st], n=n,  # type: ignore[arg-type]
                win=_f((g["res"] == "W").mean()) if n else None,
                draw=_f((g["res"] == "D").mean()) if n else None,
                loss=_f((g["res"] == "L").mean()) if n else None,
                league_win=_f(lg.get("W")), league_draw=_f(lg.get("D")), league_loss=_f(lg.get("L")),
            ))
        gf, ga = w["gf"].sum(), w["ga"].sum()
        return Tv6TeamHalftime(
            team=team, n=len(w), rows=rows,
            second_half_goal_share=_f((gf - w["ht_gf"].sum()) / gf) if gf else None,
            second_half_conceded_share=_f((ga - w["ht_ga"].sum()) / ga) if ga else None,
        )

    tot = pool["gf"].sum()
    return Tv6HalftimePanel(
        status=Tv6PanelStatus(available=True, source=data.source_file),
        seasons=[str(s) for s in seasons],
        league_second_half_share=_f((tot - pool["ht_gf"].sum()) / tot) if tot else None,
        home=team_block(ctx.home), away=team_block(ctx.away),
    )


# ---------------------------------------------------------------- Bảng 8
def _discipline_block(team: str, w: pd.DataFrame) -> Tv6TeamDiscipline:
    def mean(col: str) -> float | None:
        return _f(w[col].mean(), 2) if col in w.columns and w[col].notna().any() else None

    return Tv6TeamDiscipline(team=team, n=len(w), fouls_pg=mean("fouls_for"), fouls_against_pg=mean("fouls_against"),
                             yellow_pg=mean("yellow_cards_for"), red_pg=mean("red_cards_for"))


def _discipline_panel(data: _Data, ctx: _Ctx, lb: pd.DataFrame) -> Tv6DisciplinePanel:
    if data.source == "clean" and "fouls_for" in lb.columns:
        season = _season_of_cutoff(lb, ctx)
        league_rows = lb[lb["season"] == season]
        if len(league_rows) < 60:
            prev = sorted(lb["season"].unique())[-2:]
            league_rows = lb[lb["season"].isin(prev)]
        season_scope = f"mùa {season}" if season else "lịch sử"
        panel = Tv6DisciplinePanel(
            status=Tv6PanelStatus(available=True, source=data.source_file),
            scope=f"{DISCIPLINE_WINDOW} trận gần nhất; trung bình giải {season_scope}",
            home=_discipline_block(ctx.home, lb[lb["team"] == ctx.home].tail(DISCIPLINE_WINDOW)),
            away=_discipline_block(ctx.away, lb[lb["team"] == ctx.away].tail(DISCIPLINE_WINDOW)),
            league=_discipline_block("Trung bình giải", league_rows),
        )
        ref = None
        for row in (ctx.fixture_row, ctx.played_row):
            if row is not None:
                ref = _s(row.get("referee"))
                if ref:
                    break
        if not ref:
            panel.referee_note = "Chưa có tên trọng tài cho trận này (thường chỉ công bố vài ngày trước trận)."
        elif data.has_referee:
            panel.referee = _referee_profile(data, ctx, ref)
        return panel

    # Fallback: season averages from the committed style.csv
    st = data.style
    if st.empty or "team" not in st.columns:
        return Tv6DisciplinePanel(status=Tv6PanelStatus(
            available=False, reason="Cần clean/matches.csv hoặc training_data/style.csv."))
    seasons_avail = sorted(st["season"].astype(str).unique())
    cutoff_season = ctx.season or seasons_avail[-1]
    usable = [s for s in seasons_avail if s < cutoff_season] or seasons_avail
    season = usable[-1]
    ss = st[st["season"].astype(str) == season]

    def block(team: str) -> Tv6TeamDiscipline:
        r = ss[ss["team"] == team]
        if r.empty:
            return Tv6TeamDiscipline(team=team, n=0)
        r = r.iloc[0]
        return Tv6TeamDiscipline(team=team, n=_i(r.get("n_matches")) or 0, fouls_pg=_f(r.get("fouls"), 2),
                                 yellow_pg=_f(r.get("yellow_cards"), 2))

    return Tv6DisciplinePanel(
        status=Tv6PanelStatus(available=True, source="Training_ML_Hethong/models/training_data/style.csv",
                              reason="Chỉ có số liệu trung bình cả mùa, không có thẻ đỏ, lỗi bị phạm và trọng tài."),
        scope=f"Trung bình cả mùa {season} (mùa gần nhất trước trận)",
        home=block(ctx.home), away=block(ctx.away),
        league=Tv6TeamDiscipline(team="Trung bình giải", n=int(ss["n_matches"].sum()) if "n_matches" in ss else 0,
                                 fouls_pg=_f(ss["fouls"].mean(), 2), yellow_pg=_f(ss["yellow_cards"].mean(), 2)),
        referee_note="Cần clean/matches.csv để xem hồ sơ trọng tài.",
    )


def _referee_profile(data: _Data, ctx: _Ctx, ref: str) -> Tv6RefereeProfile:
    m = data.played[data.played["dt"] < ctx.cutoff]
    seasons = sorted(m["season"].unique())[-3:]
    pool = m[m["season"].isin(seasons)]

    def agg(df: pd.DataFrame) -> dict[str, float | None]:
        n = len(df)
        if not n:
            return {"y": None, "r": None, "f": None, "hw": None}

        def both(col: str) -> float | None:
            a, b = f"home_{col}", f"away_{col}"
            if a not in df.columns or b not in df.columns:
                return None
            return _f((pd.to_numeric(df[a], errors="coerce") + pd.to_numeric(df[b], errors="coerce")).mean(), 2)

        return {"y": both("yellow_cards"), "r": both("red_cards"), "f": both("fouls"),
                "hw": _f((df["home_goals"] > df["away_goals"]).mean())}

    mine = pool[pool["referee"].astype(str) == ref]
    a, lg = agg(mine), agg(pool)
    return Tv6RefereeProfile(
        name=ref, n=len(mine), yellow_pg=a["y"], red_pg=a["r"], fouls_pg=a["f"], home_win=a["hw"],
        league_yellow_pg=lg["y"], league_red_pg=lg["r"], league_fouls_pg=lg["f"], league_home_win=lg["hw"],
        seasons=f"{seasons[0]}–{seasons[-1]}" if seasons else None,
    )


# ---------------------------------------------------------------- Kiểm chứng
_ACTUAL_STATS = [
    ("xg", "xG (Understat)", 2), ("fm_xg", "xG (FotMob)", 2), ("shots", "Sút", 0),
    ("shots_on_target", "Sút trúng đích", 0), ("shots_inside_box", "Sút trong vòng cấm", 0),
    ("big_chances", "Cơ hội lớn", 0), ("touches_opp_box", "Chạm bóng vòng cấm đối phương", 0),
    ("possession", "Kiểm soát bóng (%)", 0), ("corners", "Phạt góc", 0), ("fouls", "Phạm lỗi", 0),
    ("yellow_cards", "Thẻ vàng", 0), ("red_cards", "Thẻ đỏ", 0),
]


def _actual_panel(ctx: _Ctx) -> Tv6ActualPanel | None:
    r = ctx.played_row
    if r is None:
        return None
    hg, ag = int(r["home_goals"]), int(r["away_goals"])
    stats = []
    for base, label, digits in _ACTUAL_STATS:
        hv, av = _f(r.get(f"home_{base}"), digits), _f(r.get(f"away_{base}"), digits)
        if hv is None or av is None:
            continue
        fmt = (lambda x: f"{x:.2f}") if digits else (lambda x: f"{int(round(x))}")
        stats.append(Tv6ActualStat(label=label, home=fmt(hv), away=fmt(av)))
    ht = None
    if _f(r.get("ht_home_goals")) is not None and _f(r.get("ht_away_goals")) is not None:
        ht = f"{int(r['ht_home_goals'])}-{int(r['ht_away_goals'])}"
    return Tv6ActualPanel(score=f"{hg}-{ag}", halftime=ht, result="H" if hg > ag else "D" if hg == ag else "A",
                          referee=_s(r.get("referee")), stats=stats)


# ---------------------------------------------------------------- entry point
def get_tv6_prematch(match_id: str | None = None, home: str | None = None, away: str | None = None) -> Tv6PrematchResponse:
    data = _get_data()
    ctx = _resolve(data, match_id, home, away)
    lb = _before(data, ctx)
    score = None
    if ctx.played_row is not None:
        score = f"{int(ctx.played_row['home_goals'])}-{int(ctx.played_row['away_goals'])}"
    return Tv6PrematchResponse(
        match=Tv6MatchContext(
            mode=ctx.mode,  # type: ignore[arg-type]
            match_id=ctx.match_id, date=_d(ctx.date), season=ctx.season,
            home_team=ctx.home, away_team=ctx.away, cutoff_date=_d(ctx.cutoff) or "", score=score,
        ),
        data_sources=_data_sources(data),
        form=_form_panel(data, ctx, lb),
        chances=_chances_panel(data, ctx, lb),
        absences=_absence_panel(data, ctx),
        rest=_rest_panel(data, ctx, lb),
        h2h=_h2h_panel(data, ctx, lb),
        halftime=_halftime_panel(data, ctx, lb),
        discipline=_discipline_panel(data, ctx, lb),
        actual=_actual_panel(ctx),
    )
