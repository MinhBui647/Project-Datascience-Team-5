"""Match Predictor & What-If Simulator service using final_models.joblib."""
from __future__ import annotations

import numpy as np
import pandas as pd

from modeling.models import proba_HDA
from modeling.poisson_dc import matrix_to_hda, predict_lams, score_matrix

from ..core.store import DataStore, clean_float, get_club_meta, resolve_team_name
from ..schemas.models import (
    ActualMatchResult,
    ClubInfo,
    FeatureComparisonItem,
    H2HMatchItem,
    H2HSummary,
    H2HTimelinePoint,
    ModelProbRow,
    PredictRequest,
    PredictResponse,
    ScorelineProb,
)

RESULT_ORDER = ["H", "D", "A"]


def _club_info(team_name: str, latest_teams: set[str]) -> ClubInfo:
    meta = get_club_meta(team_name)
    return ClubInfo(
        club_id=str(meta["club_id"]),
        team_name=str(meta["name"]),
        short_code=str(meta["short"]),
        logo_slug=meta["logo_slug"],
        in_latest_season=team_name in latest_teams,
    )


def _elo_multiplier(goal_diff: int) -> float:
    gd = abs(goal_diff)
    return 1.0 if gd <= 1 else (1.5 if gd == 2 else (11.0 + gd) / 8.0)


def _post_match_elo(last_mf: pd.Series, team: str, target_season: str) -> float | None:
    """Update pre-match Elo from last_mf by one played match (matches features.py:165-167)."""
    is_home_mf = str(last_mf["home_team"]) == team
    rh = clean_float(last_mf.get("home_elo"))
    ra = clean_float(last_mf.get("away_elo"))
    own_pre = rh if is_home_mf else ra
    if own_pre is None:
        return None
    hg = clean_float(last_mf.get("home_goals"))
    ag = clean_float(last_mf.get("away_goals"))
    elo_val = own_pre
    if rh is not None and ra is not None and hg is not None and ag is not None:
        surprise = (1.0 if hg > ag else (0.5 if hg == ag else 0.0)) - 1.0 / (
            1.0 + 10.0 ** ((ra - rh - 65.0) / 400.0)
        )
        delta = 20.0 * _elo_multiplier(int(hg - ag)) * surprise
        elo_val = (rh + delta) if is_home_mf else (ra - delta)
    previous_season = str(last_mf.get("season", ""))
    if previous_season != target_season:
        gap = max(0, int(target_season.split("/")[0]) - int(previous_season.split("/")[0]))
        elo_val = 1500.0 + 0.8 ** gap * (elo_val - 1500.0)
    return elo_val


def _season_standings_map(matches_season: pd.DataFrame) -> dict[str, dict[str, float]]:
    """Compute current season table stats (played, pts, gd, gf, ppg, position)."""
    table: dict[str, dict[str, float | str]] = {}
    for row in matches_season.itertuples():
        ht, at = str(row.home_team), str(row.away_team)
        hid = str(getattr(row, "home_club_id", ht))
        aid = str(getattr(row, "away_club_id", at))
        hg, ag = int(row.home_goals), int(row.away_goals)
        for t, cid in ((ht, hid), (at, aid)):
            if t not in table:
                table[t] = {"club_id": cid, "played": 0.0, "pts": 0.0, "gd": 0.0, "gf": 0.0}
        table[ht]["played"] = float(table[ht]["played"]) + 1
        table[at]["played"] = float(table[at]["played"]) + 1
        table[ht]["gf"] = float(table[ht]["gf"]) + hg
        table[at]["gf"] = float(table[at]["gf"]) + ag
        table[ht]["gd"] = float(table[ht]["gd"]) + (hg - ag)
        table[at]["gd"] = float(table[at]["gd"]) + (ag - hg)
        if hg > ag:
            table[ht]["pts"] = float(table[ht]["pts"]) + 3
        elif hg == ag:
            table[ht]["pts"] = float(table[ht]["pts"]) + 1
            table[at]["pts"] = float(table[at]["pts"]) + 1
        else:
            table[at]["pts"] = float(table[at]["pts"]) + 3

    ranked = sorted(
        table.items(),
        key=lambda kv: (
            -float(kv[1]["pts"]),
            -float(kv[1]["gd"]),
            -float(kv[1]["gf"]),
            str(kv[1]["club_id"]),
        ),
    )
    out: dict[str, dict[str, float]] = {}
    for idx, (team, st) in enumerate(ranked, start=1):
        played = max(float(st["played"]), 1.0)
        out[team] = {
            "position": float(idx),
            "played": float(st["played"]),
            "ppg": float(st["pts"]) / played,
        }
    return out


def _team_snapshot(
    store: DataStore,
    team: str,
    season: str,
    standings_map: dict[str, dict[str, float]],
    cutoff_date: str,
) -> dict[str, float | None]:
    """Build post-match snapshot of a team strictly at `date <= cutoff_date` (cross-season rolling 5)."""
    m_upto = store.matches[store.matches["date"] <= cutoff_date]
    m_team = m_upto[(m_upto["home_team"] == team) | (m_upto["away_team"] == team)]

    # Overall rolling last 5 matches across seasons (matches features.py:48-57)
    last5 = m_team.tail(5)
    pts_list: list[float] = []
    gf_list: list[float] = []
    ga_list: list[float] = []
    xg_list: list[float] = []
    xga_list: list[float] = []
    has_xg_cols = {"home_xg", "away_xg"}.issubset(last5.columns)

    for row in last5.itertuples():
        is_home = str(row.home_team) == team
        gf = float(row.home_goals if is_home else row.away_goals)
        ga = float(row.away_goals if is_home else row.home_goals)
        gf_list.append(gf)
        ga_list.append(ga)
        pts_list.append(3.0 if gf > ga else (1.0 if gf == ga else 0.0))
        if has_xg_cols:
            xg_v = clean_float(row.home_xg if is_home else row.away_xg)
            xga_v = clean_float(row.away_xg if is_home else row.home_xg)
            if xg_v is not None:
                xg_list.append(xg_v)
            if xga_v is not None:
                xga_list.append(xga_v)

    # Venue-specific last 5 matches across seasons
    home_last5 = m_team[m_team["home_team"] == team].tail(5)
    home_gf_list = [float(r.home_goals) for r in home_last5.itertuples()]
    away_last5 = m_team[m_team["away_team"] == team].tail(5)
    away_ga_list = [float(r.home_goals) for r in away_last5.itertuples()]

    # Latest post-match Elo up to cutoff_date
    mf_upto = store.master_features[store.master_features["date"] <= cutoff_date]
    mf_team = mf_upto[(mf_upto["home_team"] == team) | (mf_upto["away_team"] == team)]

    elo = 1500.0
    xg5: float | None = float(np.mean(xg_list)) if xg_list else None
    xga5: float | None = float(np.mean(xga_list)) if xga_list else None
    if not mf_team.empty:
        last_mf = mf_team.iloc[-1]
        post_elo = _post_match_elo(last_mf, team, season)
        if post_elo is not None:
            elo = post_elo
        if xg5 is None:
            is_home_mf = str(last_mf["home_team"]) == team
            xg5 = clean_float(last_mf.get("home_xg5" if is_home_mf else "away_xg5"))
        if xga5 is None:
            is_home_mf = str(last_mf["home_team"]) == team
            xga5 = clean_float(last_mf.get("home_xga5" if is_home_mf else "away_xga5"))

    st = standings_map.get(team, {"position": 10.0, "played": float(len(m_team)), "ppg": 1.3})

    return {
        "elo": elo,
        "position": st["position"],
        "ppg": st["ppg"],
        "points5": float(np.mean(pts_list)) if pts_list else 1.2,
        "goals_for5": float(np.mean(gf_list)) if gf_list else 1.3,
        "goals_against5": float(np.mean(ga_list)) if ga_list else 1.3,
        "home_goals_for5": float(np.mean(home_gf_list)) if home_gf_list else (float(np.mean(gf_list)) if gf_list else 1.4),
        "away_goals_against5": float(np.mean(away_ga_list)) if away_ga_list else (float(np.mean(ga_list)) if ga_list else 1.4),
        "xg5": xg5 if xg5 is not None else (float(np.mean(gf_list)) if gf_list else 1.3),
        "xga5": xga5 if xga5 is not None else (float(np.mean(ga_list)) if ga_list else 1.3),
    }


def _find_pre_match_row(
    store: DataStore,
    req: PredictRequest,
    requested_season: str,
) -> tuple[pd.Series | None, str, bool]:
    """Locate an exact pre-match row in master_features (or upcoming_features for upcoming match_id)."""
    if req.match_id:
        mf_match = store.master_features[store.master_features["match_id"] == req.match_id]
        if not mf_match.empty:
            cand = mf_match.iloc[-1]
            if str(cand["home_team"]) != req.home_team or str(cand["away_team"]) != req.away_team:
                raise ValueError(
                    f"match_id '{req.match_id}' thuộc cặp đấu "
                    f"{cand['home_team']} vs {cand['away_team']}, không khớp {req.home_team} vs {req.away_team}."
                )
            return cand, str(cand["season"]), False

        if not store.upcoming_features.empty:
            up_match = store.upcoming_features[store.upcoming_features["match_id"] == req.match_id]
            if not up_match.empty:
                cand = up_match.iloc[0]
                if str(cand["home_team"]) != req.home_team or str(cand["away_team"]) != req.away_team:
                    raise ValueError(
                        f"match_id '{req.match_id}' thuộc cặp đấu "
                        f"{cand['home_team']} vs {cand['away_team']}, không khớp {req.home_team} vs {req.away_team}."
                    )
                return cand, str(cand["season"]), True

        raise ValueError(f"Không tìm thấy trận đấu với match_id '{req.match_id}'.")

    if requested_season != store.latest_season:
        mf_match = store.master_features[
            (store.master_features["season"] == requested_season)
            & (store.master_features["home_team"] == req.home_team)
            & (store.master_features["away_team"] == req.away_team)
        ]
        if not mf_match.empty:
            return mf_match.iloc[-1], requested_season, False

    return None, requested_season, False


def _mf_float(mf_row: pd.Series, col: str) -> float | None:
    return clean_float(mf_row.get(col))


def _val_or(val: float | None, default: float) -> float:
    return default if val is None else val


def _apply_delta(base_val: float | None, delta: float, min_val: float | None = None, neutral: float = 1.3) -> float | None:
    if abs(delta) <= 1e-9:
        return base_val
    start = base_val if base_val is not None else neutral
    out = start + delta
    return max(min_val, out) if min_val is not None else out


def _diff_opt(a: float | None, b: float | None) -> float | None:
    return (a - b) if (a is not None and b is not None) else None


def predict_matchup(store: DataStore, req: PredictRequest) -> PredictResponse:
    req = req.model_copy(update={
        "home_team": resolve_team_name(req.home_team, store.all_teams),
        "away_team": resolve_team_name(req.away_team, store.all_teams),
    })
    if req.home_team == req.away_team:
        raise ValueError("Đội chủ nhà và đội khách phải khác nhau.")
    if req.home_team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{req.home_team}'.")
    if req.away_team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{req.away_team}'.")

    requested_season = req.season if req.season and req.season in store.seasons else store.latest_season
    mf_row, season, is_upcoming_fixture = _find_pre_match_row(store, req, requested_season)

    # Check upcoming official fixtures when evaluating latest_season without match_id
    if mf_row is None and season == store.latest_season and not store.upcoming_features.empty:
        up = store.upcoming_features[
            (store.upcoming_features["season"] == season)
            & (store.upcoming_features["home_team"] == req.home_team)
            & (store.upcoming_features["away_team"] == req.away_team)
        ]
        if not up.empty:
            mf_row = up.iloc[0]
            is_upcoming_fixture = True

    m_season = store.matches[store.matches["season"] == season]
    what_if_active = any(
        abs(v) > 1e-9
        for v in (
            req.elo_delta_home,
            req.elo_delta_away,
            req.xg_delta_home,
            req.xg_delta_away,
            req.goals_delta_home,
            req.goals_delta_away,
        )
    )

    if mf_row is not None:
        prediction_mode = "season_latest" if is_upcoming_fixture else "pre_match_replay"
        snapshot_date: str | None = (
            str(mf_row["date"]) if pd.notna(mf_row.get("date")) else None
        )

        # Strict pre-match values from mf_row (keep NaN for missing GW1/pre-2014 features -> imputer handles identically)
        home_elo = _apply_delta(_mf_float(mf_row, "home_elo"), req.elo_delta_home, neutral=1500.0)
        away_elo = _apply_delta(_mf_float(mf_row, "away_elo"), req.elo_delta_away, neutral=1500.0)
        elo_diff_base = _mf_float(mf_row, "elo_diff")
        elo_diff = (
            (elo_diff_base + (req.elo_delta_home - req.elo_delta_away))
            if elo_diff_base is not None
            else _diff_opt(home_elo, away_elo)
        )

        xg_active = abs(req.xg_delta_home) > 1e-9 or abs(req.xg_delta_away) > 1e-9
        home_xg5_raw = _mf_float(mf_row, "home_xg5")
        away_xg5_raw = _mf_float(mf_row, "away_xg5")
        home_xg5 = _apply_delta(home_xg5_raw, req.xg_delta_home, min_val=0.0, neutral=1.3)
        away_xg5 = _apply_delta(away_xg5_raw, req.xg_delta_away, min_val=0.0, neutral=1.3)
        if xg_active:
            if home_xg5 is None:
                home_xg5 = 1.3
            if away_xg5 is None:
                away_xg5 = 1.3
        diff_xg5_base = _mf_float(mf_row, "diff_xg5")
        if home_xg5 is not None and away_xg5 is not None:
            diff_xg5 = home_xg5 - away_xg5
        else:
            diff_xg5 = (
                (diff_xg5_base + (req.xg_delta_home - req.xg_delta_away))
                if diff_xg5_base is not None
                else None
            )
        diff_xga5 = _mf_float(mf_row, "diff_xga5")

        home_pos = _mf_float(mf_row, "home_position")
        away_pos = _mf_float(mf_row, "away_position")
        position_diff = _mf_float(mf_row, "position_diff")
        if position_diff is None:
            position_diff = _diff_opt(home_pos, away_pos)

        home_ppg = _mf_float(mf_row, "home_ppg")
        away_ppg = _mf_float(mf_row, "away_ppg")
        diff_ppg = _mf_float(mf_row, "diff_ppg")
        if diff_ppg is None:
            diff_ppg = _diff_opt(home_ppg, away_ppg)

        home_pts5 = _mf_float(mf_row, "home_points5")
        away_pts5 = _mf_float(mf_row, "away_points5")
        diff_points5 = _mf_float(mf_row, "diff_points5")
        if diff_points5 is None:
            diff_points5 = _diff_opt(home_pts5, away_pts5)

        goals_active = abs(req.goals_delta_home) > 1e-9 or abs(req.goals_delta_away) > 1e-9
        home_gf5 = _apply_delta(_mf_float(mf_row, "home_goals_for5"), req.goals_delta_home, min_val=0.0, neutral=1.3)
        away_gf5 = _apply_delta(_mf_float(mf_row, "away_goals_for5"), req.goals_delta_away, min_val=0.0, neutral=1.3)
        if goals_active:
            if home_gf5 is None:
                home_gf5 = 1.3
            if away_gf5 is None:
                away_gf5 = 1.3
        diff_gf5_base = _mf_float(mf_row, "diff_goals_for5")
        if home_gf5 is not None and away_gf5 is not None:
            diff_goals_for5 = home_gf5 - away_gf5
        else:
            diff_goals_for5 = (
                (diff_gf5_base + (req.goals_delta_home - req.goals_delta_away))
                if diff_gf5_base is not None
                else None
            )
        home_home_gf5 = _apply_delta(
            _mf_float(mf_row, "home_home_goals_for5"), req.goals_delta_home, min_val=0.0, neutral=1.4
        )

        home_ga5 = _mf_float(mf_row, "home_goals_against5")
        away_ga5 = _mf_float(mf_row, "away_goals_against5")
        diff_ga5 = _mf_float(mf_row, "diff_goals_against5")
        if diff_ga5 is None:
            diff_ga5 = _diff_opt(home_ga5, away_ga5)
        away_away_ga5 = _mf_float(mf_row, "away_away_goals_against5")

        row_dict: dict[str, Any] = {}
        for col in mf_row.index:
            val = mf_row[col]
            if isinstance(val, (int, float, np.integer, np.floating)) or pd.isna(val):
                row_dict[str(col)] = np.nan if pd.isna(val) else float(val)
        row_dict.update(
            {
                "elo_diff": np.nan if elo_diff is None else float(elo_diff),
                "position_diff": np.nan if position_diff is None else float(position_diff),
                "diff_points5": np.nan if diff_points5 is None else float(diff_points5),
                "diff_goals_for5": np.nan if diff_goals_for5 is None else float(diff_goals_for5),
                "diff_goals_against5": np.nan if diff_ga5 is None else float(diff_ga5),
                "diff_ppg": np.nan if diff_ppg is None else float(diff_ppg),
                "home_goals_for5": np.nan if home_gf5 is None else float(home_gf5),
                "home_goals_against5": np.nan if home_ga5 is None else float(home_ga5),
                "away_goals_for5": np.nan if away_gf5 is None else float(away_gf5),
                "away_goals_against5": np.nan if away_ga5 is None else float(away_ga5),
                "home_home_goals_for5": np.nan if home_home_gf5 is None else float(home_home_gf5),
                "away_away_goals_against5": np.nan if away_away_ga5 is None else float(away_away_ga5),
                "diff_xg5": np.nan if diff_xg5 is None else float(diff_xg5),
                "diff_xga5": np.nan if diff_xga5 is None else float(diff_xga5),
            }
        )
    else:
        prediction_mode = "season_latest"
        snapshot_date = (
            str(m_season["date"].max())
            if not m_season.empty
            else str(store.matches["date"].max())
        )
        m_season_upto = m_season[m_season["date"] <= snapshot_date]
        standings_map = _season_standings_map(m_season_upto)
        h_snap = _team_snapshot(store, req.home_team, season, standings_map, snapshot_date)
        a_snap = _team_snapshot(store, req.away_team, season, standings_map, snapshot_date)

        home_elo = _val_or(h_snap["elo"], 1500.0) + req.elo_delta_home
        away_elo = _val_or(a_snap["elo"], 1500.0) + req.elo_delta_away
        elo_diff = home_elo - away_elo

        home_xg5 = max(0.0, _val_or(h_snap["xg5"], 1.3) + req.xg_delta_home)
        away_xg5 = max(0.0, _val_or(a_snap["xg5"], 1.3) + req.xg_delta_away)
        diff_xg5 = home_xg5 - away_xg5
        diff_xga5 = _val_or(h_snap["xga5"], 1.3) - _val_or(a_snap["xga5"], 1.3)

        home_pos = _val_or(h_snap["position"], 10.0)
        away_pos = _val_or(a_snap["position"], 10.0)
        position_diff = home_pos - away_pos

        home_ppg = _val_or(h_snap["ppg"], 1.3)
        away_ppg = _val_or(a_snap["ppg"], 1.3)
        diff_ppg = home_ppg - away_ppg

        home_pts5 = _val_or(h_snap["points5"], 1.2)
        away_pts5 = _val_or(a_snap["points5"], 1.2)
        diff_points5 = home_pts5 - away_pts5

        home_gf5 = max(0.0, _val_or(h_snap["goals_for5"], 1.3) + req.goals_delta_home)
        away_gf5 = max(0.0, _val_or(a_snap["goals_for5"], 1.3) + req.goals_delta_away)
        diff_goals_for5 = home_gf5 - away_gf5
        home_home_gf5 = max(0.0, _val_or(h_snap["home_goals_for5"], 1.4) + req.goals_delta_home)

        home_ga5 = _val_or(h_snap["goals_against5"], 1.3)
        away_ga5 = _val_or(a_snap["goals_against5"], 1.3)
        diff_ga5 = home_ga5 - away_ga5
        away_away_ga5 = _val_or(a_snap["away_goals_against5"], 1.4)

        row_dict = {
            "elo_diff": elo_diff,
            "position_diff": position_diff,
            "diff_points5": diff_points5,
            "diff_goals_for5": diff_goals_for5,
            "diff_goals_against5": diff_ga5,
            "diff_ppg": diff_ppg,
            "home_goals_for5": home_gf5,
            "home_goals_against5": home_ga5,
            "away_goals_for5": away_gf5,
            "away_goals_against5": away_ga5,
            "home_home_goals_for5": home_home_gf5,
            "away_away_goals_against5": away_away_ga5,
            "diff_xg5": diff_xg5,
            "diff_xga5": diff_xga5,
        }

    row_df = pd.DataFrame([row_dict])

    bundle = store.model_bundle
    poi_feats = list(bundle["poi_feats"])
    final_spec = bundle.get("final_spec", {})
    final_kind = final_spec.get("kind", "lr")
    rho = float(bundle["rho"])
    w_blend = float(final_spec.get("w", bundle.get("blend_weight", 0.25)))

    lam_h_arr, lam_a_arr = predict_lams(bundle["poisson_models"], row_df, poi_feats)
    lam_h = float(lam_h_arr[0])
    lam_a = float(lam_a_arr[0])
    row_df["lam_h"] = lam_h
    row_df["lam_a"] = lam_a
    row_df["lam_diff"] = lam_h - lam_a

    mat = score_matrix(lam_h_arr, lam_a_arr, rho)[0]
    p_dc = matrix_to_hda(mat[None, ...])[0]

    if final_kind in ("lr", "hgb"):
        feats = list(getattr(bundle["final_model"], "feature_names_in_", final_spec["feats"]))
        p_primary = proba_HDA(bundle["final_model"], row_df[feats])[0]
        p_lr = p_primary
    elif final_kind == "dc":
        p_primary = p_dc
        p_lr = p_dc
    elif final_kind == "blend":
        a_feats = list(getattr(bundle["final_model"], "feature_names_in_", final_spec["a"]["feats"]))
        p_lr = proba_HDA(bundle["final_model"], row_df[a_feats])[0]
        p_primary = w_blend * p_lr + (1.0 - w_blend) * p_dc
    else:
        p_primary = p_dc
        p_lr = p_dc

    p_blend = w_blend * p_lr + (1.0 - w_blend) * p_dc

    def _to_row(code: str, label: str, probs: np.ndarray) -> ModelProbRow:
        ph, pd_, pa = float(probs[0]), float(probs[1]), float(probs[2])
        best_idx = int(np.argmax([ph, pd_, pa]))
        return ModelProbRow(
            model=code,
            label=label,
            p_home=round(ph, 4),
            p_draw=round(pd_, 4),
            p_away=round(pa, 4),
            predicted_result=RESULT_ORDER[best_idx],
        )

    m3_row = _to_row("M3", f"{bundle.get('final_name', 'M3 · LR 6 + lam_diff')} (Mô hình chính)", p_primary)
    m4_row = _to_row("M4", "M4 · Dixon–Coles (Ma trận tỷ số)", p_dc)
    m7_row = _to_row("M7", f"M7 · Blend ({w_blend:.2f} LR + {1.0 - w_blend:.2f} DC)", p_blend)

    # 7x7 score matrix for heatmap (goals 0..6)
    mat_7 = [[round(float(mat[i, j]), 5) for j in range(7)] for i in range(7)]

    # Top 6 likeliest scorelines across 11x11
    score_items: list[ScorelineProb] = []
    for i in range(mat.shape[0]):
        for j in range(mat.shape[1]):
            score_items.append(
                ScorelineProb(
                    score=f"{i}-{j}",
                    home_goals=i,
                    away_goals=j,
                    probability=round(float(mat[i, j]), 4),
                )
            )
    score_items.sort(key=lambda x: x.probability, reverse=True)
    top_scores = score_items[:6]

    # Derived markets from full 11x11 matrix
    ii, jj = np.meshgrid(np.arange(mat.shape[0]), np.arange(mat.shape[1]), indexing="ij")
    over_2_5 = float(mat[(ii + jj) >= 3].sum())
    btts = float(mat[(ii >= 1) & (jj >= 1)].sum())
    home_cs = float(mat[:, 0].sum())
    away_cs = float(mat[0, :].sum())

    # Feature comparison list (handle None cleanly when pre-match features are missing)
    feature_comparison = [
        FeatureComparisonItem(
            key="elo",
            label="Điểm sức mạnh Elo",
            home_value=clean_float(home_elo, 1),
            away_value=clean_float(away_elo, 1),
            diff=clean_float(elo_diff, 1),
            unit="",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="position",
            label="Thứ hạng mùa giải",
            home_value=clean_float(home_pos, 0),
            away_value=clean_float(away_pos, 0),
            diff=clean_float(position_diff, 0),
            unit="#",
            higher_is_better=False,
        ),
        FeatureComparisonItem(
            key="ppg",
            label="Điểm TB / trận (mùa)",
            home_value=clean_float(home_ppg, 2),
            away_value=clean_float(away_ppg, 2),
            diff=clean_float(diff_ppg, 2),
            unit="đ",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="points5",
            label="Phong độ 5 trận (điểm/trận)",
            home_value=clean_float(home_pts5, 2),
            away_value=clean_float(away_pts5, 2),
            diff=clean_float(diff_points5, 2),
            unit="đ",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="xg5",
            label="xG TB 5 trận",
            home_value=clean_float(home_xg5, 2),
            away_value=clean_float(away_xg5, 2),
            diff=clean_float(diff_xg5, 2),
            unit="xG",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="goals_for5",
            label="Bàn thắng TB 5 trận",
            home_value=clean_float(home_gf5, 2),
            away_value=clean_float(away_gf5, 2),
            diff=clean_float(diff_goals_for5, 2),
            unit="bàn",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="goals_against5",
            label="Bàn thua TB 5 trận",
            home_value=clean_float(home_ga5, 2),
            away_value=clean_float(away_ga5, 2),
            diff=clean_float(diff_ga5, 2),
            unit="bàn",
            higher_is_better=False,
        ),
    ]

    # H2H filtered by temporal snapshot cutoff (prevent future leakage)
    h2h_df = store.matches[
        ((store.matches["home_team"] == req.home_team) & (store.matches["away_team"] == req.away_team))
        | ((store.matches["home_team"] == req.away_team) & (store.matches["away_team"] == req.home_team))
    ]
    if prediction_mode == "pre_match_replay" and snapshot_date:
        h2h_df = h2h_df[h2h_df["date"] < snapshot_date]
    elif snapshot_date:
        h2h_df = h2h_df[h2h_df["date"] <= snapshot_date]

    h_wins = 0
    draws = 0
    a_wins = 0
    for row in h2h_df.itertuples():
        hg, ag = int(row.home_goals), int(row.away_goals)
        if hg == ag:
            draws += 1
        elif (str(row.home_team) == req.home_team and hg > ag) or (
            str(row.away_team) == req.home_team and ag > hg
        ):
            h_wins += 1
        else:
            a_wins += 1

    recent_h2h = [
        H2HMatchItem(
            date=str(r.date),
            season=str(r.season),
            home_team=str(r.home_team),
            away_team=str(r.away_team),
            home_goals=int(r.home_goals),
            away_goals=int(r.away_goals),
            result=str(r.result),
        )
        for r in h2h_df.tail(6).iloc[::-1].itertuples()
    ]

    h2h_timeline = [
        H2HTimelinePoint(
            date=str(r.date),
            season=str(r.season),
            home_team=str(r.home_team),
            away_team=str(r.away_team),
            home_goals=int(r.home_goals),
            away_goals=int(r.away_goals),
            gd_home=(
                int(r.home_goals) - int(r.away_goals)
                if str(r.home_team) == req.home_team
                else int(r.away_goals) - int(r.home_goals)
            ),
        )
        for r in h2h_df.itertuples()
    ]

    denom = 3 * h_wins + 3 * a_wins + 2 * draws
    points_share_home = round((3 * h_wins + draws) / denom, 4) if denom > 0 else None
    lopsidedness = (
        round(abs(points_share_home - 0.5), 4)
        if points_share_home is not None
        else None
    )

    actual_match = None
    if prediction_mode == "pre_match_replay":
        exact_df = (
            m_season[m_season["match_id"] == req.match_id]
            if req.match_id
            else m_season[(m_season["home_team"] == req.home_team) & (m_season["away_team"] == req.away_team)]
        )
        if exact_df.empty and req.match_id:
            exact_df = m_season[(m_season["home_team"] == req.home_team) & (m_season["away_team"] == req.away_team)]
        if not exact_df.empty:
            r = exact_df.iloc[-1]
            actual_match = ActualMatchResult(
                match_id=str(r["match_id"]),
                date=str(r["date"]),
                season=str(r["season"]),
                home_goals=int(r["home_goals"]),
                away_goals=int(r["away_goals"]),
                result=str(r["result"]),
                score=f"{int(r['home_goals'])}-{int(r['away_goals'])}",
            )

    return PredictResponse(
        home_club=_club_info(req.home_team, store.latest_teams),
        away_club=_club_info(req.away_team, store.latest_teams),
        season=season,
        prediction_mode=prediction_mode,
        snapshot_date=snapshot_date,
        what_if_active=what_if_active,
        lam_home=round(lam_h, 3),
        lam_away=round(lam_a, 3),
        rho=round(rho, 5),
        models=[m3_row, m4_row, m7_row],
        primary_probs=m3_row if final_kind == "lr" else _to_row(final_kind.upper(), bundle.get("final_name", final_kind), p_primary),
        score_matrix_7x7=mat_7,
        top_scores=top_scores,
        derived_markets={
            "over_2_5": round(over_2_5, 4),
            "btts": round(btts, 4),
            "home_clean_sheet": round(home_cs, 4),
            "away_clean_sheet": round(away_cs, 4),
        },
        feature_comparison=feature_comparison,
        h2h=H2HSummary(
            total_meetings=len(h2h_df),
            home_team_wins=h_wins,
            draws=draws,
            away_team_wins=a_wins,
            points_share_home=points_share_home,
            lopsidedness=lopsidedness,
            recent_matches=recent_h2h,
            timeline=h2h_timeline,
        ),
        actual_match=actual_match,
    )
