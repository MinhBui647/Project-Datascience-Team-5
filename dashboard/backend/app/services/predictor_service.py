"""Match Predictor & What-If Simulator service using final_models.joblib."""
from __future__ import annotations

import numpy as np
import pandas as pd

from modeling.models import proba_HDA
from modeling.poisson_dc import matrix_to_hda, predict_lams, score_matrix

from ..core.store import DataStore, clean_float, get_club_meta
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


def _season_standings_map(matches_season: pd.DataFrame) -> dict[str, dict[str, float]]:
    """Compute current season table stats (played, pts, gd, gf, ppg, position)."""
    table: dict[str, dict[str, float]] = {}
    for row in matches_season.itertuples():
        ht, at = str(row.home_team), str(row.away_team)
        hg, ag = int(row.home_goals), int(row.away_goals)
        for t in (ht, at):
            if t not in table:
                table[t] = {"played": 0.0, "pts": 0.0, "gd": 0.0, "gf": 0.0}
        table[ht]["played"] += 1
        table[at]["played"] += 1
        table[ht]["gf"] += hg
        table[at]["gf"] += ag
        table[ht]["gd"] += hg - ag
        table[at]["gd"] += ag - hg
        if hg > ag:
            table[ht]["pts"] += 3
        elif hg == ag:
            table[ht]["pts"] += 1
            table[at]["pts"] += 1
        else:
            table[at]["pts"] += 3

    ranked = sorted(
        table.items(),
        key=lambda kv: (kv[1]["pts"], kv[1]["gd"], kv[1]["gf"]),
        reverse=True,
    )
    out: dict[str, dict[str, float]] = {}
    for idx, (team, st) in enumerate(ranked, start=1):
        played = max(st["played"], 1.0)
        out[team] = {
            "position": float(idx),
            "played": st["played"],
            "ppg": st["pts"] / played,
        }
    return out


def _team_snapshot(
    store: DataStore,
    team: str,
    season: str,
    standings_map: dict[str, dict[str, float]],
) -> dict[str, float | None]:
    """Build current snapshot of a team at end of `season` (fallback to all-time latest)."""
    m_season = store.matches[store.matches["season"] == season]
    m_team = m_season[(m_season["home_team"] == team) | (m_season["away_team"] == team)]
    if m_team.empty:
        m_team = store.matches[(store.matches["home_team"] == team) | (store.matches["away_team"] == team)]

    # Overall rolling last 5 matches (mean per match, matching master_features.csv scale)
    last5 = m_team.tail(5)
    pts_list: list[float] = []
    gf_list: list[float] = []
    ga_list: list[float] = []
    for row in last5.itertuples():
        is_home = str(row.home_team) == team
        gf = float(row.home_goals if is_home else row.away_goals)
        ga = float(row.away_goals if is_home else row.home_goals)
        gf_list.append(gf)
        ga_list.append(ga)
        pts_list.append(3.0 if gf > ga else (1.0 if gf == ga else 0.0))

    # Venue-specific last 5 matches
    home_last5 = m_team[m_team["home_team"] == team].tail(5)
    home_gf_list = [float(r.home_goals) for r in home_last5.itertuples()]
    away_last5 = m_team[m_team["away_team"] == team].tail(5)
    away_ga_list = [float(r.home_goals) for r in away_last5.itertuples()]

    # Latest pre-match Elo & xG5/xGA5 from master_features.csv
    mf_season = store.master_features[store.master_features["season"] == season]
    mf_team = mf_season[(mf_season["home_team"] == team) | (mf_season["away_team"] == team)]
    if mf_team.empty:
        mf_team = store.master_features[
            (store.master_features["home_team"] == team) | (store.master_features["away_team"] == team)
        ]

    elo = 1500.0
    xg5: float | None = None
    xga5: float | None = None
    if not mf_team.empty:
        last_mf = mf_team.iloc[-1]
        is_home_mf = str(last_mf["home_team"]) == team
        elo_val = clean_float(last_mf["home_elo"] if is_home_mf else last_mf["away_elo"])
        if elo_val is not None:
            elo = elo_val
        xg_val = clean_float(last_mf["home_xg5"] if is_home_mf else last_mf["away_xg5"])
        xga_val = clean_float(last_mf["home_xga5"] if is_home_mf else last_mf["away_xga5"])
        if xg_val is not None:
            xg5 = xg_val
        if xga_val is not None:
            xga5 = xga_val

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
) -> tuple[pd.Series | None, str]:
    """Locate an exact pre-match row in master_features for historical/match_id replay."""
    if req.match_id:
        mf_match = store.master_features[store.master_features["match_id"] == req.match_id]
        if mf_match.empty:
            raise ValueError(f"Không tìm thấy trận đấu với match_id '{req.match_id}'.")
        cand = mf_match.iloc[-1]
        if str(cand["home_team"]) != req.home_team or str(cand["away_team"]) != req.away_team:
            raise ValueError(
                f"match_id '{req.match_id}' thuộc cặp đấu "
                f"{cand['home_team']} vs {cand['away_team']}, không khớp {req.home_team} vs {req.away_team}."
            )
        return cand, str(cand["season"])

    if requested_season != store.latest_season:
        mf_match = store.master_features[
            (store.master_features["season"] == requested_season)
            & (store.master_features["home_team"] == req.home_team)
            & (store.master_features["away_team"] == req.away_team)
        ]
        if not mf_match.empty:
            return mf_match.iloc[-1], requested_season

    return None, requested_season


def _resolve_val(
    mf_row: pd.Series | None,
    mf_col: str,
    snap: dict[str, float | None],
    snap_key: str,
    default: float,
) -> float:
    """Resolve feature value from pre-match row if valid, else fall back to team snapshot."""
    if mf_row is not None:
        v = clean_float(mf_row.get(mf_col))
        if v is not None:
            return v
    sv = snap.get(snap_key)
    return float(sv) if sv is not None else default


def predict_matchup(store: DataStore, req: PredictRequest) -> PredictResponse:
    if req.home_team == req.away_team:
        raise ValueError("Đội chủ nhà và đội khách phải khác nhau.")
    if req.home_team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{req.home_team}'.")
    if req.away_team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{req.away_team}'.")

    requested_season = req.season if req.season and req.season in store.seasons else store.latest_season
    mf_row, season = _find_pre_match_row(store, req, requested_season)

    m_season = store.matches[store.matches["season"] == season]
    standings_map = _season_standings_map(m_season)

    h_snap = _team_snapshot(store, req.home_team, season, standings_map)
    a_snap = _team_snapshot(store, req.away_team, season, standings_map)

    if mf_row is not None:
        prediction_mode = "pre_match_replay"
        snapshot_date: str | None = str(mf_row["date"])
    else:
        prediction_mode = "season_latest"
        snapshot_date = (
            str(m_season["date"].max())
            if not m_season.empty
            else str(store.matches["date"].max())
        )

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

    home_elo = _resolve_val(mf_row, "home_elo", h_snap, "elo", 1500.0) + req.elo_delta_home
    away_elo = _resolve_val(mf_row, "away_elo", a_snap, "elo", 1500.0) + req.elo_delta_away
    home_xg5 = max(0.1, _resolve_val(mf_row, "home_xg5", h_snap, "xg5", 1.3) + req.xg_delta_home)
    away_xg5 = max(0.1, _resolve_val(mf_row, "away_xg5", a_snap, "xg5", 1.3) + req.xg_delta_away)
    home_xga5 = _resolve_val(mf_row, "home_xga5", h_snap, "xga5", 1.3)
    away_xga5 = _resolve_val(mf_row, "away_xga5", a_snap, "xga5", 1.3)

    home_pos = _resolve_val(mf_row, "home_position", h_snap, "position", 10.0)
    away_pos = _resolve_val(mf_row, "away_position", a_snap, "position", 10.0)
    home_ppg = _resolve_val(mf_row, "home_ppg", h_snap, "ppg", 1.3)
    away_ppg = _resolve_val(mf_row, "away_ppg", a_snap, "ppg", 1.3)
    home_pts5 = _resolve_val(mf_row, "home_points5", h_snap, "points5", 1.2)
    away_pts5 = _resolve_val(mf_row, "away_points5", a_snap, "points5", 1.2)

    home_gf5_base = _resolve_val(mf_row, "home_goals_for5", h_snap, "goals_for5", 1.3)
    away_gf5_base = _resolve_val(mf_row, "away_goals_for5", a_snap, "goals_for5", 1.3)
    home_home_gf5_base = _resolve_val(
        mf_row, "home_home_goals_for5", h_snap, "home_goals_for5", home_gf5_base
    )

    home_gf5 = max(0.1, home_gf5_base + req.goals_delta_home)
    away_gf5 = max(0.1, away_gf5_base + req.goals_delta_away)
    home_home_gf5 = max(0.1, home_home_gf5_base + req.goals_delta_home)

    home_ga5 = _resolve_val(mf_row, "home_goals_against5", h_snap, "goals_against5", 1.3)
    away_ga5 = _resolve_val(mf_row, "away_goals_against5", a_snap, "goals_against5", 1.3)
    away_away_ga5 = _resolve_val(
        mf_row, "away_away_goals_against5", a_snap, "away_goals_against5", away_ga5
    )

    row_dict = {
        "elo_diff": home_elo - away_elo,
        "position_diff": home_pos - away_pos,
        "diff_points5": home_pts5 - away_pts5,
        "diff_goals_for5": home_gf5 - away_gf5,
        "diff_goals_against5": home_ga5 - away_ga5,
        "diff_ppg": home_ppg - away_ppg,
        "home_goals_for5": home_gf5,
        "home_goals_against5": home_ga5,
        "away_goals_for5": away_gf5,
        "away_goals_against5": away_ga5,
        "home_home_goals_for5": home_home_gf5,
        "away_away_goals_against5": away_away_ga5,
        "diff_xg5": home_xg5 - away_xg5,
        "diff_xga5": home_xga5 - away_xga5,
    }
    row_df = pd.DataFrame([row_dict])

    bundle = store.model_bundle
    poi_feats = list(bundle["poi_feats"])
    lr_feats = list(bundle["final_spec"]["feats"])
    rho = float(bundle["rho"])

    lam_h_arr, lam_a_arr = predict_lams(bundle["poisson_models"], row_df, poi_feats)
    lam_h = float(lam_h_arr[0])
    lam_a = float(lam_a_arr[0])
    row_df["lam_diff"] = lam_h - lam_a

    p_lr = proba_HDA(bundle["final_model"], row_df[lr_feats])[0]
    mat = score_matrix(lam_h_arr, lam_a_arr, rho)[0]
    p_dc = matrix_to_hda(mat[None, ...])[0]
    p_blend = 0.25 * p_lr + 0.75 * p_dc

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

    m3_row = _to_row("M3", "M3 · LR 6 + lam_diff (Mô hình chính)", p_lr)
    m4_row = _to_row("M4", "M4 · Dixon–Coles (Ma trận tỷ số)", p_dc)
    m7_row = _to_row("M7", "M7 · Blend (0.25 LR + 0.75 DC)", p_blend)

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

    # Feature comparison list
    feature_comparison = [
        FeatureComparisonItem(
            key="elo",
            label="Điểm sức mạnh Elo",
            home_value=round(home_elo, 1),
            away_value=round(away_elo, 1),
            diff=round(home_elo - away_elo, 1),
            unit="",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="position",
            label="Thứ hạng mùa giải",
            home_value=round(home_pos, 0),
            away_value=round(away_pos, 0),
            diff=round(home_pos - away_pos, 0),
            unit="#",
            higher_is_better=False,
        ),
        FeatureComparisonItem(
            key="ppg",
            label="Điểm TB / trận (mùa)",
            home_value=round(home_ppg, 2),
            away_value=round(away_ppg, 2),
            diff=round(home_ppg - away_ppg, 2),
            unit="đ",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="points5",
            label="Phong độ 5 trận (điểm/trận)",
            home_value=round(home_pts5, 2),
            away_value=round(away_pts5, 2),
            diff=round(home_pts5 - away_pts5, 2),
            unit="đ",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="xg5",
            label="xG TB 5 trận",
            home_value=round(home_xg5, 2),
            away_value=round(away_xg5, 2),
            diff=round(home_xg5 - away_xg5, 2),
            unit="xG",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="goals_for5",
            label="Bàn thắng TB 5 trận",
            home_value=round(home_gf5, 2),
            away_value=round(away_gf5, 2),
            diff=round(home_gf5 - away_gf5, 2),
            unit="bàn",
            higher_is_better=True,
        ),
        FeatureComparisonItem(
            key="goals_against5",
            label="Bàn thua TB 5 trận",
            home_value=round(home_ga5, 2),
            away_value=round(away_ga5, 2),
            diff=round(home_ga5 - away_ga5, 2),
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

    latest_teams = set(store.matches[store.matches["season"] == store.latest_season]["home_team"].unique())

    return PredictResponse(
        home_club=_club_info(req.home_team, latest_teams),
        away_club=_club_info(req.away_team, latest_teams),
        season=season,
        prediction_mode=prediction_mode,
        snapshot_date=snapshot_date,
        what_if_active=what_if_active,
        lam_home=round(lam_h, 3),
        lam_away=round(lam_a, 3),
        rho=round(rho, 5),
        models=[m3_row, m4_row, m7_row],
        primary_probs=m3_row,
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
