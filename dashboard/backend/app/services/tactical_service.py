"""Dynamic Pre-Match Tactical Analytics & League Style Map service (TV8 formulas, zero leakage)."""
from __future__ import annotations

from dataclasses import dataclass
import threading
from typing import Any

import numpy as np
import pandas as pd

from ..core.store import DataStore, clean_float, get_club_meta, resolve_team_name
from ..schemas.models import (
    ClubTacticalPoint,
    LeagueTacticalMapResponse,
    TacticalMatchupResponse,
    TacticalSideMetrics,
)

EPS = 1e-6

# Bayesian priors matching TV8 specification for teams with zero prior history
_PRIOR_TEAM: dict[str, float | None] = {
    "dominance_pct": 50.0,
    "dominance_score_100": 50.0,
    "second_half_net_goals": 0.0,
    "second_half_goal_share_pct": 55.0,
    "second_half_score_100": 50.0,
    "lead_hold_pct": 80.0,
    "comeback_pct": 20.0,
    "resilience_score_100": 42.1,
    "chance_quality_score_100": 39.4,
    "xg_per_shot": None,
    "finishing_conv_pct": 25.0,
    "finishing_score_100": 32.1,
    "finishing_over_xg": None,
    "points5": None,
    "goals_for5": None,
    "goals_against5": None,
}

_TEAM_METRIC_COLS: tuple[str, ...] = (
    "dominance_pct",
    "dominance_score_100",
    "second_half_net_goals",
    "second_half_goal_share_pct",
    "second_half_score_100",
    "lead_hold_pct",
    "comeback_pct",
    "resilience_score_100",
    "chance_quality_score_100",
    "xg_per_shot",
    "finishing_conv_pct",
    "finishing_score_100",
    "finishing_over_xg",
    "points5",
    "goals_for5",
    "goals_against5",
)


@dataclass
class _TacticalCache:
    version: str
    by_match_side: dict[tuple[str, int], dict[str, Any]]
    by_team: dict[str, pd.DataFrame]
    by_team_home: dict[str, pd.DataFrame]
    by_team_away: dict[str, pd.DataFrame]


_CACHE_LOCK = threading.Lock()
_CACHE: _TacticalCache | None = None


def _scale_series_to_100(series: pd.Series, low: float, high: float) -> pd.Series:
    return (((series - low) / (high - low)) * 100.0).clip(0.0, 100.0).round(1)


def _scale_val_to_100(val: float, low: float, high: float) -> float:
    return round(float(np.clip(((val - low) / (high - low)) * 100.0, 0.0, 100.0)), 1)


def _safe_float(val: Any, digits: int, default: float) -> float:
    cleaned = clean_float(val, digits)
    return cleaned if cleaned is not None else default


def _col_float(df: pd.DataFrame, col: str) -> pd.Series:
    if col in df.columns:
        return pd.to_numeric(df[col], errors="coerce").astype(float).replace([np.inf, -np.inf], np.nan)
    return pd.Series(np.nan, index=df.index, dtype=float)


def _compute_window_metrics(
    long_df: pd.DataFrame,
    shift_prior: bool,
) -> dict[str, pd.Series]:
    """Compute all 5 per-team tactical groups + rolling-5 base stats for pre-match or post-match."""
    def _ewm6_mean(col: str) -> pd.Series:
        return long_df.groupby("team", group_keys=False)[col].transform(
            lambda x: (x.shift(1) if shift_prior else x).ewm(span=6, min_periods=1).mean()
        )

    def _roll_sum_series(series: pd.Series, win: int, min_p: int) -> pd.Series:
        return series.groupby(long_df["team"], group_keys=False).transform(
            lambda x: (x.shift(1) if shift_prior else x).rolling(win, min_periods=min_p).sum()
        )

    def _roll_sum(col: str, win: int, min_p: int) -> pd.Series:
        return _roll_sum_series(long_df[col], win, min_p)

    def _roll_mean(col: str, win: int, min_p: int) -> pd.Series:
        return long_df.groupby("team", group_keys=False)[col].transform(
            lambda x: (x.shift(1) if shift_prior else x).rolling(win, min_periods=min_p).mean()
        )

    # 1. Dominance (EWMA span=6)
    dom_raw = _ewm6_mean("match_dom").fillna(0.50)
    dominance_pct = (dom_raw * 100.0).round(1)
    dominance_score_100 = _scale_series_to_100(dom_raw, 0.30, 0.70)

    # 2. Second-half surge (Rolling 10; mask denominator to rows with HT goals)
    h2_net = _roll_mean("gd2h", 10, 1).fillna(0.0)
    g2h_sum10 = _roll_sum("g2h", 10, 1).fillna(0.0)
    gf_sum10 = _roll_sum("gf", 10, 1).fillna(0.0)
    gf_for_h2_sum10 = _roll_sum_series(long_df["gf"].where(long_df["g2h"].notna()), 10, 1).fillna(0.0)
    h2_share = (g2h_sum10 + 3.0 * 0.55) / (gf_for_h2_sum10 + 3.0)
    second_half_net_goals = h2_net.round(2)
    second_half_goal_share_pct = (h2_share * 100.0).round(1)
    second_half_score_100 = _scale_series_to_100(h2_net, -1.0, 1.0)

    # 3. Resilience: lead hold & comeback (Rolling 10, Bayesian prior 80% / 20%)
    lead_cnt = _roll_sum("lead_ht", 10, 1).fillna(0.0)
    won_lead = _roll_sum("won_lead_ht", 10, 1).fillna(0.0)
    lead_hold = (won_lead + 3.0 * 0.80) / (lead_cnt + 3.0)

    trail_cnt = _roll_sum("trail_ht", 10, 1).fillna(0.0)
    pts_trail = _roll_sum("pts_trail_ht", 10, 1).fillna(0.0)
    comeback = (pts_trail + 3.0 * 0.20) / (trail_cnt + 3.0)

    lead_hold_pct = (lead_hold * 100.0).round(1)
    comeback_pct = (comeback * 100.0).round(1)
    resilience_score_100 = _scale_series_to_100(0.60 * lead_hold + 0.40 * comeback, 0.40, 0.78)

    # 4. Chance quality & box penetration (Rolling 10; aligned numerator/denominator coverage)
    shots_sum10 = _roll_sum("shots_for", 10, 1).fillna(0.0)
    sot_sum10 = _roll_sum("sot_for", 10, 1).fillna(0.0)
    bp_mean10 = _roll_mean("box_pressure_raw", 10, 1).fillna(7.5)

    shots_for_sot_sum10 = _roll_sum_series(long_df["shots_for"].where(long_df["sot_for"].notna()), 10, 1).fillna(0.0)
    shot_acc = (sot_sum10 + 5.0 * 0.42) / (shots_for_sot_sum10 + 5.0)
    box_proxy = 0.50 * shot_acc + 0.50 * np.minimum(bp_mean10 / 12.0, 1.0)

    box_shots_sum10 = _roll_sum("box_shots", 10, 3)
    shots_for_box_sum10 = _roll_sum_series(long_df["shots_for"].where(long_df["box_shots"].notna()), 10, 3)
    box_shots_ratio = (box_shots_sum10 + 5.0 * 0.65) / (shots_for_box_sum10 + 5.0)
    box_touches_mean10 = _roll_mean("box_touches", 10, 3)
    box_touches_norm = np.minimum(box_touches_mean10 / 35.0, 1.0)

    cq_raw = np.where(
        box_shots_ratio.notna() & box_touches_norm.notna(),
        0.45 * box_shots_ratio + 0.35 * shot_acc + 0.20 * box_touches_norm,
        np.where(box_shots_ratio.notna(), 0.55 * box_shots_ratio + 0.45 * shot_acc, box_proxy),
    )
    chance_quality_score_100 = _scale_series_to_100(
        pd.Series(cq_raw, index=long_df.index).fillna(0.5225), 0.42, 0.68
    )

    xg_sum10 = _roll_sum("xg", 10, 3)
    shots_for_xg_sum10 = _roll_sum_series(long_df["shots_for"].where(long_df["xg"].notna()), 10, 3)
    xg_per_shot = pd.Series(
        np.where(
            xg_sum10.notna() & shots_for_xg_sum10.notna(),
            (xg_sum10 / (shots_for_xg_sum10 + 1.0)).round(3),
            np.nan,
        ),
        index=long_df.index,
    )

    # 5. Finishing efficiency (Rolling 10; mask gf to rows with SOT)
    gf_for_sot_sum10 = _roll_sum_series(long_df["gf"].where(long_df["sot_for"].notna()), 10, 1).fillna(0.0)
    fin_raw = (gf_for_sot_sum10 + 10.0 * 0.25) / (sot_sum10 + 10.0)
    finishing_conv_pct = (fin_raw * 100.0).round(1)
    finishing_score_100 = _scale_series_to_100(fin_raw, 0.16, 0.44)
    finishing_over_xg = _roll_mean("g_minus_xg", 10, 3).round(2)

    # Rolling 5 overall base stats for Venue Fortress / Away Travel
    points5 = _roll_mean("pts", 5, 1)
    goals_for5 = _roll_mean("gf", 5, 1)
    goals_against5 = _roll_mean("ga", 5, 1)

    return {
        "dominance_pct": dominance_pct,
        "dominance_score_100": dominance_score_100,
        "second_half_net_goals": second_half_net_goals,
        "second_half_goal_share_pct": second_half_goal_share_pct,
        "second_half_score_100": second_half_score_100,
        "lead_hold_pct": lead_hold_pct,
        "comeback_pct": comeback_pct,
        "resilience_score_100": resilience_score_100,
        "chance_quality_score_100": chance_quality_score_100,
        "xg_per_shot": xg_per_shot,
        "finishing_conv_pct": finishing_conv_pct,
        "finishing_score_100": finishing_score_100,
        "finishing_over_xg": finishing_over_xg,
        "points5": points5,
        "goals_for5": goals_for5,
        "goals_against5": goals_against5,
    }


def _build_cache(store: DataStore) -> _TacticalCache:
    """Build per-team match-level pre-match and post-match tactical tables from store.matches."""
    m = store.matches.sort_values(["date", "match_id"]).reset_index(drop=True)

    home_rec = pd.DataFrame({
        "match_id": m["match_id"].astype(str),
        "season": m["season"].astype(str),
        "date": m["date"].astype(str),
        "team": m["home_team"].astype(str),
        "is_home": 1,
        "gf": _col_float(m, "home_goals"),
        "ga": _col_float(m, "away_goals"),
        "ht_gf": _col_float(m, "ht_home_goals"),
        "ht_ga": _col_float(m, "ht_away_goals"),
        "shots_for": _col_float(m, "home_shots"),
        "shots_against": _col_float(m, "away_shots"),
        "sot_for": _col_float(m, "home_shots_on_target"),
        "sot_against": _col_float(m, "away_shots_on_target"),
        "corners_for": _col_float(m, "home_corners"),
        "corners_against": _col_float(m, "away_corners"),
        "poss": _col_float(m, "home_possession"),
        "xg": _col_float(m, "home_xg"),
        "box_shots": _col_float(m, "home_shots_inside_box"),
        "box_touches": _col_float(m, "home_touches_opp_box"),
    })
    away_rec = pd.DataFrame({
        "match_id": m["match_id"].astype(str),
        "season": m["season"].astype(str),
        "date": m["date"].astype(str),
        "team": m["away_team"].astype(str),
        "is_home": 0,
        "gf": _col_float(m, "away_goals"),
        "ga": _col_float(m, "home_goals"),
        "ht_gf": _col_float(m, "ht_away_goals"),
        "ht_ga": _col_float(m, "ht_home_goals"),
        "shots_for": _col_float(m, "away_shots"),
        "shots_against": _col_float(m, "home_shots"),
        "sot_for": _col_float(m, "away_shots_on_target"),
        "sot_against": _col_float(m, "home_shots_on_target"),
        "corners_for": _col_float(m, "away_corners"),
        "corners_against": _col_float(m, "home_corners"),
        "poss": _col_float(m, "away_possession"),
        "xg": _col_float(m, "away_xg"),
        "box_shots": _col_float(m, "away_shots_inside_box"),
        "box_touches": _col_float(m, "away_touches_opp_box"),
    })

    long_df = pd.concat([home_rec, away_rec], ignore_index=True)
    long_df = long_df.sort_values(["team", "date", "match_id"]).reset_index(drop=True)

    # Single-match quantities (aggregated ONLY after rolling/shift)
    shot_share = long_df["shots_for"] / (long_df["shots_for"] + long_df["shots_against"] + EPS)
    sot_share = long_df["sot_for"] / (long_df["sot_for"] + long_df["sot_against"] + EPS)
    corner_share = long_df["corners_for"] / (long_df["corners_for"] + long_df["corners_against"] + EPS)
    base_dom = 0.40 * shot_share + 0.35 * sot_share + 0.25 * corner_share
    poss_frac = long_df["poss"] / 100.0
    long_df["match_dom"] = np.where(
        long_df["poss"].notna() & base_dom.notna(),
        0.80 * base_dom + 0.20 * poss_frac,
        np.where(base_dom.notna(), base_dom, poss_frac),
    )

    long_df["g2h"] = long_df["gf"] - long_df["ht_gf"]
    long_df["ga2h"] = long_df["ga"] - long_df["ht_ga"]
    long_df["gd2h"] = long_df["g2h"] - long_df["ga2h"]

    ht_valid = long_df["ht_gf"].notna() & long_df["ht_ga"].notna()
    long_df["lead_ht"] = np.where(ht_valid & (long_df["ht_gf"] > long_df["ht_ga"]), 1.0, 0.0)
    long_df["won_lead_ht"] = np.where(
        ht_valid & (long_df["ht_gf"] > long_df["ht_ga"]) & (long_df["gf"] > long_df["ga"]),
        1.0,
        0.0,
    )
    long_df["trail_ht"] = np.where(ht_valid & (long_df["ht_gf"] < long_df["ht_ga"]), 1.0, 0.0)
    long_df["pts_trail_ht"] = np.where(
        ht_valid & (long_df["ht_gf"] < long_df["ht_ga"]) & (long_df["gf"] >= long_df["ga"]),
        1.0,
        0.0,
    )

    long_df["box_pressure_raw"] = long_df["sot_for"] + 0.50 * long_df["corners_for"]
    long_df["g_minus_xg"] = long_df["gf"] - long_df["xg"]
    long_df["pts"] = np.where(
        long_df["gf"] > long_df["ga"], 3.0, np.where(long_df["gf"] == long_df["ga"], 1.0, 0.0)
    )

    pre_cols = _compute_window_metrics(long_df, shift_prior=True)
    post_cols = _compute_window_metrics(long_df, shift_prior=False)

    for col in _TEAM_METRIC_COLS:
        long_df[f"{col}_pre"] = pre_cols[col]
        long_df[f"{col}_post"] = post_cols[col]

    # Venue-specific rolling 5 (grouped by team + is_home)
    v_grp = long_df.groupby(["team", "is_home"], group_keys=False)
    long_df["venue_points5_pre"] = v_grp["pts"].transform(lambda x: x.shift(1).rolling(5, min_periods=1).mean())
    long_df["venue_points5_post"] = v_grp["pts"].transform(lambda x: x.rolling(5, min_periods=1).mean())
    long_df["venue_goals_for5_pre"] = v_grp["gf"].transform(lambda x: x.shift(1).rolling(5, min_periods=1).mean())
    long_df["venue_goals_for5_post"] = v_grp["gf"].transform(lambda x: x.rolling(5, min_periods=1).mean())
    long_df["venue_goals_against5_pre"] = v_grp["ga"].transform(lambda x: x.shift(1).rolling(5, min_periods=1).mean())
    long_df["venue_goals_against5_post"] = v_grp["ga"].transform(lambda x: x.rolling(5, min_periods=1).mean())

    # Index structures for O(1) replay & fast cutoff snapshots
    keep_cols = (
        ["match_id", "season", "date", "team", "is_home"]
        + [f"{c}_pre" for c in _TEAM_METRIC_COLS]
        + [f"{c}_post" for c in _TEAM_METRIC_COLS]
        + [
            "venue_points5_pre",
            "venue_points5_post",
            "venue_goals_for5_pre",
            "venue_goals_for5_post",
            "venue_goals_against5_pre",
            "venue_goals_against5_post",
        ]
    )
    slim = long_df[keep_cols]

    by_match_side: dict[tuple[str, int], dict[str, Any]] = {}
    for rec in slim.to_dict(orient="records"):
        by_match_side[(str(rec["match_id"]), int(rec["is_home"]))] = rec

    by_team: dict[str, pd.DataFrame] = {}
    by_team_home: dict[str, pd.DataFrame] = {}
    by_team_away: dict[str, pd.DataFrame] = {}
    for team_name, t_df in slim.groupby("team", sort=False):
        t_key = str(team_name)
        t_sorted = t_df.reset_index(drop=True)
        by_team[t_key] = t_sorted
        by_team_home[t_key] = t_sorted[t_sorted["is_home"] == 1].reset_index(drop=True)
        by_team_away[t_key] = t_sorted[t_sorted["is_home"] == 0].reset_index(drop=True)

    return _TacticalCache(
        version=store.version,
        by_match_side=by_match_side,
        by_team=by_team,
        by_team_home=by_team_home,
        by_team_away=by_team_away,
    )


def _get_cache(store: DataStore) -> _TacticalCache:
    global _CACHE
    if _CACHE is not None and _CACHE.version == store.version:
        return _CACHE
    with _CACHE_LOCK:
        if _CACHE is None or _CACHE.version != store.version:
            _CACHE = _build_cache(store)
        return _CACHE


def _extract_team_dict(row: dict[str, Any] | pd.Series | None, suffix: str) -> dict[str, float | None]:
    if row is None:
        return dict(_PRIOR_TEAM)
    out: dict[str, float | None] = {}
    for col in _TEAM_METRIC_COLS:
        val = row.get(f"{col}_{suffix}")
        prior = _PRIOR_TEAM[col]
        if col in ("xg_per_shot", "finishing_over_xg"):
            digits = 3 if col == "xg_per_shot" else 2
            out[col] = clean_float(val, digits)
        elif col in ("points5", "goals_for5", "goals_against5"):
            out[col] = clean_float(val)
        elif col == "second_half_net_goals":
            out[col] = _safe_float(val, 2, float(prior if prior is not None else 0.0))
        else:
            out[col] = _safe_float(val, 1, float(prior if prior is not None else 0.0))
    return out


def _generate_team_badges(
    dom: float,
    h2: float,
    res: float,
    cq: float,
    fin: float,
    ven: float | None = None,
    side: str = "overall",
) -> list[str]:
    badges: list[str] = []
    if dom >= 70.0:
        badges.append("Áp đảo thế trận")
    elif dom <= 30.0:
        badges.append("Kiểm soát thấp (≤30)")

    if h2 >= 70.0:
        badges.append("Hiệp 2 tốt (≥70)")
    elif h2 <= 30.0:
        badges.append("Hiệp 2 kém (≤30)")

    if fin >= 70.0:
        badges.append("Dứt điểm tốt (≥70)")
    elif fin <= 30.0:
        badges.append("Dứt điểm kém (≤30)")

    if cq >= 72.0:
        badges.append("Cơ hội vòng cấm cao (≥72)")

    if res >= 72.0:
        badges.append("Giữ lợi thế tốt")
    elif res <= 30.0:
        badges.append("Giữ lợi thế kém (≤30)")

    if ven is not None:
        if side == "home" and ven >= 70.0:
            badges.append("Hiệu suất sân nhà cao")
        elif side == "away" and ven >= 70.0:
            badges.append("Hiệu suất sân khách cao")
        elif side == "away" and ven <= 30.0:
            badges.append("Sân khách yếu")

    return badges[:3] if badges else ["Phong độ cân bằng"]


def _generate_match_badges(
    home_team: str,
    away_team: str,
    home_dom: float,
    away_dom: float,
    h2h_tempo: float,
    home_h2h_edge: float,
    away_h2h_edge: float,
) -> list[str]:
    tags: list[str] = []
    if h2h_tempo >= 65.0:
        tags.append("H2H nhiều bàn")
    elif h2h_tempo <= 35.0:
        tags.append("H2H ít bàn")
    else:
        tags.append("H2H Nhịp độ trung bình")

    if abs(home_dom - away_dom) >= 25.0:
        tags.append("Thế trận một chiều")
    else:
        tags.append("Thế trận giằng co")

    if home_h2h_edge >= 70.0:
        tags.append(f"H2H nghiêng về {home_team}")
    elif away_h2h_edge >= 70.0:
        tags.append(f"H2H nghiêng về {away_team}")
    return tags


def _generate_auto_insights(
    home_side: TacticalSideMetrics,
    away_side: TacticalSideMetrics,
    h2h_avg_goals: float,
    h2h_over25_pct: float,
    h2h_tempo: float,
) -> list[str]:
    h, a = home_side.team_name, away_side.team_name
    tempo_desc = (
        "cởi mở, nhiều bàn thắng"
        if h2h_tempo >= 65.0
        else ("chặt chẽ, ít bàn" if h2h_tempo <= 35.0 else "cân bằng")
    )
    return [
        f"Đối đầu H2H & Sân bãi: 5 lần gặp gần nhất có nhịp độ {tempo_desc} "
        f"(TB {h2h_avg_goals:.2f} bàn/trận, {h2h_over25_pct:.0f}% trận có ≥ 3 bàn); "
        f"chênh lệch điểm sân bãi của {h} trên sân nhà là {home_side.venue_raw:+.2f} so với sân khách của {a} là {away_side.venue_raw:+.2f}."
    ]


def _compute_h2h_tactical(
    store: DataStore,
    home_team: str,
    away_team: str,
    snapshot_date: str,
    strict_before: bool,
) -> tuple[float, float, float, float, float]:
    """Compute shrunk H2H goal tempo & directional edge strictly respecting snapshot cutoff."""
    h2h_df = store.matches[
        ((store.matches["home_team"] == home_team) & (store.matches["away_team"] == away_team))
        | ((store.matches["home_team"] == away_team) & (store.matches["away_team"] == home_team))
    ]
    if strict_before:
        h2h_df = h2h_df[h2h_df["date"] < snapshot_date]
    else:
        h2h_df = h2h_df[h2h_df["date"] <= snapshot_date]

    last5 = h2h_df.tail(5)
    cnt = float(len(last5))
    if cnt > 0.0:
        tot_g = last5["home_goals"].astype(float) + last5["away_goals"].astype(float)
        tot_sum = float(tot_g.sum())
        o25_sum = float((tot_g >= 3.0).sum())
        gd_sum = sum(
            (float(r.home_goals) - float(r.away_goals))
            if str(r.home_team) == home_team
            else (float(r.away_goals) - float(r.home_goals))
            for r in last5.itertuples()
        )
        mean_gd = gd_sum / cnt
    else:
        tot_sum = 0.0
        o25_sum = 0.0
        mean_gd = 0.0

    avg_goals = (tot_sum + 3.0 * 2.75) / (cnt + 3.0)
    o25_rate = (o25_sum + 3.0 * 0.52) / (cnt + 3.0)
    gd_shrunk = (cnt / (cnt + 3.0)) * mean_gd

    return (
        round(avg_goals, 2),
        round(o25_rate * 100.0, 1),
        _scale_val_to_100(avg_goals, 1.80, 3.80),
        _scale_val_to_100(gd_shrunk, -1.50, 1.50),
        _scale_val_to_100(-gd_shrunk, -1.50, 1.50),
    )


def _locate_matchup_mode(
    store: DataStore,
    home_team: str,
    away_team: str,
    season: str | None,
    match_id: str | None,
) -> tuple[str, str, str, str | None]:
    """Match predictor_service.py exact replay vs season_latest cutoff semantics."""
    requested_season = season if season and season in store.seasons else store.latest_season

    if match_id:
        hit = store.matches[store.matches["match_id"] == match_id]
        if not hit.empty:
            cand = hit.iloc[-1]
            if str(cand["home_team"]) != home_team or str(cand["away_team"]) != away_team:
                raise ValueError(
                    f"match_id '{match_id}' thuộc cặp đấu "
                    f"{cand['home_team']} vs {cand['away_team']}, không khớp {home_team} vs {away_team}."
                )
            return "pre_match_replay", str(cand["season"]), str(cand["date"]), str(cand["match_id"])

        if not store.upcoming_matches.empty:
            up_hit = store.upcoming_matches[store.upcoming_matches["match_id"] == match_id]
            if not up_hit.empty:
                cand = up_hit.iloc[0]
                if str(cand["home_team"]) != home_team or str(cand["away_team"]) != away_team:
                    raise ValueError(
                        f"match_id '{match_id}' thuộc cặp đấu "
                        f"{cand['home_team']} vs {cand['away_team']}, không khớp {home_team} vs {away_team}."
                    )
                cand_season = str(cand["season"]) if pd.notna(cand.get("season")) else requested_season
                m_season = store.matches[store.matches["season"] == cand_season]
                snap = (
                    str(cand["date"])
                    if pd.notna(cand.get("date"))
                    else (str(m_season["date"].max()) if not m_season.empty else str(store.matches["date"].max()))
                )
                return "season_latest", cand_season, snap, None

        raise ValueError(f"Không tìm thấy trận đấu với match_id '{match_id}'.")

    if requested_season != store.latest_season:
        hit = store.matches[
            (store.matches["season"] == requested_season)
            & (store.matches["home_team"] == home_team)
            & (store.matches["away_team"] == away_team)
        ]
        if not hit.empty:
            cand = hit.iloc[-1]
            return "pre_match_replay", requested_season, str(cand["date"]), str(cand["match_id"])

    if requested_season == store.latest_season and not store.upcoming_matches.empty:
        up = store.upcoming_matches[
            (store.upcoming_matches["season"] == requested_season)
            & (store.upcoming_matches["home_team"] == home_team)
            & (store.upcoming_matches["away_team"] == away_team)
        ]
        if not up.empty and pd.notna(up.iloc[0].get("date")):
            return "season_latest", requested_season, str(up.iloc[0]["date"]), None

    m_season = store.matches[store.matches["season"] == requested_season]
    snapshot_date = (
        str(m_season["date"].max())
        if not m_season.empty
        else str(store.matches["date"].max())
    )
    return "season_latest", requested_season, snapshot_date, None


def _latest_row_upto(df: pd.DataFrame | None, cutoff_date: str) -> pd.Series | None:
    if df is None or df.empty:
        return None
    sub = df[df["date"] <= cutoff_date]
    if sub.empty:
        return None
    return sub.iloc[-1]


def _num(vals: dict[str, float | None], key: str, default: float) -> float:
    v = vals[key]
    return float(v) if v is not None else default


def _build_side_metrics(
    team_name: str,
    vals: dict[str, float | None],
    h2h_edge_score_100: float,
    venue_raw: float,
    side: str,
) -> TacticalSideMetrics:
    meta = get_club_meta(team_name)
    venue_score_100 = (
        _scale_val_to_100(venue_raw, -1.50, 1.80)
        if side == "home"
        else _scale_val_to_100(venue_raw, -1.80, 1.50)
    )
    dom = _num(vals, "dominance_score_100", 50.0)
    h2 = _num(vals, "second_half_score_100", 50.0)
    res = _num(vals, "resilience_score_100", 42.1)
    cq = _num(vals, "chance_quality_score_100", 39.4)
    fin = _num(vals, "finishing_score_100", 32.1)

    return TacticalSideMetrics(
        team_name=team_name,
        short_code=str(meta["short"]),
        dominance_score_100=dom,
        dominance_pct=_num(vals, "dominance_pct", 50.0),
        second_half_score_100=h2,
        second_half_net_goals=_num(vals, "second_half_net_goals", 0.0),
        second_half_goal_share_pct=_num(vals, "second_half_goal_share_pct", 55.0),
        resilience_score_100=res,
        lead_hold_pct=_num(vals, "lead_hold_pct", 80.0),
        comeback_pct=_num(vals, "comeback_pct", 20.0),
        chance_quality_score_100=cq,
        xg_per_shot=vals["xg_per_shot"],
        finishing_score_100=fin,
        finishing_conv_pct=_num(vals, "finishing_conv_pct", 25.0),
        finishing_over_xg=vals["finishing_over_xg"],
        h2h_edge_score_100=h2h_edge_score_100,
        venue_score_100=venue_score_100,
        venue_raw=round(venue_raw, 2),
        badges=_generate_team_badges(dom, h2, res, cq, fin, ven=venue_score_100, side=side),
    )


def get_tactical_matchup(
    store: DataStore,
    home_team: str,
    away_team: str,
    season: str | None = None,
    match_id: str | None = None,
) -> TacticalMatchupResponse:
    """Compute pre-match tactical profile comparison, badges, H2H tempo, and Vietnamese auto-insights."""
    home_team = resolve_team_name(home_team, store.all_teams)
    away_team = resolve_team_name(away_team, store.all_teams)
    if home_team == away_team:
        raise ValueError("Đội chủ nhà và đội khách phải khác nhau.")
    if home_team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{home_team}'.")
    if away_team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{away_team}'.")

    cache = _get_cache(store)
    mode, sel_season, snapshot_date, resolved_mid = _locate_matchup_mode(
        store, home_team, away_team, season, match_id
    )

    if mode == "pre_match_replay" and resolved_mid is not None:
        h_row = cache.by_match_side.get((resolved_mid, 1))
        a_row = cache.by_match_side.get((resolved_mid, 0))
        h_vals = _extract_team_dict(h_row, "pre")
        a_vals = _extract_team_dict(a_row, "pre")

        h_home_pts5 = clean_float(h_row.get("venue_points5_pre")) if h_row else None
        h_home_gf5 = clean_float(h_row.get("venue_goals_for5_pre")) if h_row else None
        h_pts5, h_gf5 = h_vals["points5"], h_vals["goals_for5"]
        h_fortress = (
            (h_home_pts5 - h_pts5) + 0.50 * (h_home_gf5 - h_gf5)
            if None not in (h_home_pts5, h_pts5, h_home_gf5, h_gf5)
            else 0.0
        )

        a_away_pts5 = clean_float(a_row.get("venue_points5_pre")) if a_row else None
        a_away_ga5 = clean_float(a_row.get("venue_goals_against5_pre")) if a_row else None
        a_pts5, a_ga5 = a_vals["points5"], a_vals["goals_against5"]
        a_travel = (
            (a_away_pts5 - a_pts5) - 0.50 * (a_away_ga5 - a_ga5)
            if None not in (a_away_pts5, a_pts5, a_away_ga5, a_ga5)
            else 0.0
        )
        strict_h2h_before = True
    else:
        h_row_s = _latest_row_upto(cache.by_team.get(home_team), snapshot_date)
        a_row_s = _latest_row_upto(cache.by_team.get(away_team), snapshot_date)
        h_vals = _extract_team_dict(h_row_s, "post")
        a_vals = _extract_team_dict(a_row_s, "post")

        hh_row = _latest_row_upto(cache.by_team_home.get(home_team), snapshot_date)
        h_home_pts5 = clean_float(hh_row.get("venue_points5_post")) if hh_row is not None else None
        h_home_gf5 = clean_float(hh_row.get("venue_goals_for5_post")) if hh_row is not None else None
        h_pts5, h_gf5 = h_vals["points5"], h_vals["goals_for5"]
        h_fortress = (
            (h_home_pts5 - h_pts5) + 0.50 * (h_home_gf5 - h_gf5)
            if None not in (h_home_pts5, h_pts5, h_home_gf5, h_gf5)
            else 0.0
        )

        aa_row = _latest_row_upto(cache.by_team_away.get(away_team), snapshot_date)
        a_away_pts5 = clean_float(aa_row.get("venue_points5_post")) if aa_row is not None else None
        a_away_ga5 = clean_float(aa_row.get("venue_goals_against5_post")) if aa_row is not None else None
        a_pts5, a_ga5 = a_vals["points5"], a_vals["goals_against5"]
        a_travel = (
            (a_away_pts5 - a_pts5) - 0.50 * (a_away_ga5 - a_ga5)
            if None not in (a_away_pts5, a_pts5, a_away_ga5, a_ga5)
            else 0.0
        )
        strict_h2h_before = False

    h2h_avg_goals, h2h_over25_pct, h2h_tempo, home_h2h_edge, away_h2h_edge = _compute_h2h_tactical(
        store, home_team, away_team, snapshot_date, strict_before=strict_h2h_before
    )

    home_side = _build_side_metrics(home_team, h_vals, home_h2h_edge, h_fortress, side="home")
    away_side = _build_side_metrics(away_team, a_vals, away_h2h_edge, a_travel, side="away")

    match_badges = _generate_match_badges(
        home_team,
        away_team,
        home_side.dominance_score_100,
        away_side.dominance_score_100,
        h2h_tempo,
        home_h2h_edge,
        away_h2h_edge,
    )
    auto_insights = _generate_auto_insights(
        home_side, away_side, h2h_avg_goals, h2h_over25_pct, h2h_tempo
    )

    return TacticalMatchupResponse(
        season=sel_season,
        prediction_mode=mode,
        snapshot_date=snapshot_date,
        home=home_side,
        away=away_side,
        h2h_avg_total_goals=h2h_avg_goals,
        h2h_over25_pct=h2h_over25_pct,
        h2h_goal_tempo_score_100=h2h_tempo,
        match_badges=match_badges,
        auto_insights=auto_insights,
    )


def _zone_for_rank(rank: int, total_teams: int) -> str:
    if rank <= 4:
        return "ucl"
    if rank <= 6:
        return "uel"
    if rank > total_teams - 3:
        return "relegation"
    return "midtable"


def get_league_tactical_map(
    store: DataStore,
    season: str | None = None,
) -> LeagueTacticalMapResponse:
    """Compute end-of-season (date <= max_season_date) tactical map joined with standings rank & zone."""
    sel_season = season if season and season in store.seasons else store.latest_season
    m_season = store.matches[store.matches["season"] == sel_season].sort_values(["date", "match_id"])
    if m_season.empty:
        raise ValueError(f"Không có dữ liệu trận đấu cho mùa {sel_season}.")

    as_of_date = str(m_season["date"].max())
    cache = _get_cache(store)

    # Standings aggregation matching league_service.py
    table: dict[str, dict[str, int]] = {}
    for row in m_season.itertuples():
        ht, at = str(row.home_team), str(row.away_team)
        hg, ag = int(row.home_goals), int(row.away_goals)
        for team, gf, ga in ((ht, hg, ag), (at, ag, hg)):
            if team not in table:
                table[team] = {"pts": 0, "gf": 0, "ga": 0}
            table[team]["gf"] += gf
            table[team]["ga"] += ga
            if gf > ga:
                table[team]["pts"] += 3
            elif gf == ga:
                table[team]["pts"] += 1

    ordered_teams = sorted(
        table.items(),
        key=lambda kv: (-kv[1]["pts"], -(kv[1]["gf"] - kv[1]["ga"]), -kv[1]["gf"], kv[0]),
    )
    n_teams = len(ordered_teams)

    clubs: list[ClubTacticalPoint] = []
    for rank, (team, _) in enumerate(ordered_teams, start=1):
        meta = get_club_meta(team)
        t_row = _latest_row_upto(cache.by_team.get(team), as_of_date)
        vals = _extract_team_dict(t_row, "post")

        dom = _num(vals, "dominance_score_100", 50.0)
        h2 = _num(vals, "second_half_score_100", 50.0)
        res = _num(vals, "resilience_score_100", 42.1)
        cq = _num(vals, "chance_quality_score_100", 39.4)
        fin = _num(vals, "finishing_score_100", 32.1)

        clubs.append(
            ClubTacticalPoint(
                club_id=str(meta["club_id"]),
                team_name=team,
                short_code=str(meta["short"]),
                logo_slug=meta["logo_slug"],
                rank=rank,
                zone=_zone_for_rank(rank, n_teams),
                dominance_score_100=dom,
                dominance_pct=_num(vals, "dominance_pct", 50.0),
                finishing_score_100=fin,
                finishing_conv_pct=_num(vals, "finishing_conv_pct", 25.0),
                chance_quality_score_100=cq,
                second_half_score_100=h2,
                resilience_score_100=res,
                xg_per_shot=vals["xg_per_shot"],
                badges=_generate_team_badges(dom, h2, res, cq, fin, ven=None, side="overall"),
            )
        )

    return LeagueTacticalMapResponse(
        season=sel_season,
        as_of_date=as_of_date,
        clubs=clubs,
    )
