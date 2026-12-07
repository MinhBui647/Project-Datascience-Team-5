"""League Standings, Round-by-Round Race, 27-Season EDA, and Club Detail service."""
from __future__ import annotations

import numpy as np
import pandas as pd

from ..core.store import DataStore, clean_float, get_club_meta, resolve_team_name
from ..schemas.models import (
    ClubCompareResponse,
    ClubCompareSeries,
    ClubDetailResponse,
    ClubInfo,
    ClubMatchLogRow,
    ClubSeasonCurve,
    ClubSeasonCurvePoint,
    ClubSeasonElo,
    ClubTimeSeriesPoint,
    ClubTrajectory,
    ClubVenueSeasonRow,
    ClubVenueSummaryRow,
    EdaResponse,
    LeagueOverviewResponse,
    SeasonEdaRow,
    SeasonKpi,
    StandingsRow,
    TrajectoryPoint,
)


def _zone_for_rank(rank: int, total_teams: int) -> str:
    if rank <= 4:
        return "ucl"
    if rank <= 6:
        return "uel"
    if rank > total_teams - 3:
        return "relegation"
    return "midtable"


def get_league_overview(store: DataStore, season: str | None = None) -> LeagueOverviewResponse:
    sel_season = season if season and season in store.seasons else store.latest_season
    m_df = store.matches[store.matches["season"] == sel_season].sort_values(["date", "match_id"])
    mf_df = store.master_features[store.master_features["season"] == sel_season].set_index("match_id")

    if m_df.empty:
        raise ValueError(f"Không có dữ liệu trận đấu cho mùa {sel_season}.")

    stats: dict[str, dict] = {}
    traj_raw: dict[str, list[dict]] = {}

    for row in m_df.itertuples():
        ht, at = str(row.home_team), str(row.away_team)
        hid, aid = str(row.home_club_id), str(row.away_club_id)
        hg, ag = int(row.home_goals), int(row.away_goals)
        mid = str(row.match_id)
        dt = str(row.date)

        mf_row = mf_df.loc[mid] if mid in mf_df.index else None
        if isinstance(mf_row, pd.DataFrame):
            mf_row = mf_row.iloc[0]

        for team, cid, gf, ga, is_home in (
            (ht, hid, hg, ag, True),
            (at, aid, ag, hg, False),
        ):
            if team not in stats:
                stats[team] = {
                    "club_id": cid,
                    "played": 0,
                    "won": 0,
                    "drawn": 0,
                    "lost": 0,
                    "gf": 0,
                    "ga": 0,
                    "pts": 0,
                    "form": [],
                    "elo": None,
                    "xg5": None,
                }
                traj_raw[team] = []

            st = stats[team]
            st["played"] += 1
            st["gf"] += gf
            st["ga"] += ga
            if gf > ga:
                st["won"] += 1
                st["pts"] += 3
                st["form"].append("W")
            elif gf == ga:
                st["drawn"] += 1
                st["pts"] += 1
                st["form"].append("D")
            else:
                st["lost"] += 1
                st["form"].append("L")

            elo_val = None
            xg5_val = None
            if mf_row is not None:
                elo_val = clean_float(mf_row.get("home_elo" if is_home else "away_elo"), 1)
                xg5_val = clean_float(mf_row.get("home_xg5" if is_home else "away_xg5"), 2)
                if elo_val is not None:
                    st["elo"] = elo_val
                if xg5_val is not None:
                    st["xg5"] = xg5_val

            traj_raw[team].append(
                {
                    "match_number": st["played"],
                    "date": dt,
                    "cum_pts": st["pts"],
                    "cum_gd": st["gf"] - st["ga"],
                    "cum_gf": st["gf"],
                    "elo": elo_val,
                    "xg5": xg5_val,
                }
            )

    # Compute round_rank at each match_number across ALL teams in the season
    max_n = max((len(v) for v in traj_raw.values()), default=0)
    for mn in range(1, max_n + 1):
        snapshot = []
        active_teams: list[str] = []
        for t, pts_list in traj_raw.items():
            if not pts_list:
                continue
            if len(pts_list) >= mn:
                pt = pts_list[mn - 1]
                active_teams.append(t)
            else:
                pt = pts_list[-1]
            snapshot.append((t, pt["cum_pts"], pt["cum_gd"], pt["cum_gf"]))
        snapshot.sort(key=lambda x: (x[1], x[2], x[3]), reverse=True)
        rank_map = {t: idx for idx, (t, _, _, _) in enumerate(snapshot, start=1)}
        for t in active_teams:
            traj_raw[t][mn - 1]["round_rank"] = rank_map[t]

    ordered_teams = sorted(
        stats.items(),
        key=lambda kv: (kv[1]["pts"], kv[1]["gf"] - kv[1]["ga"], kv[1]["gf"]),
        reverse=True,
    )

    n_teams = len(ordered_teams)
    standings: list[StandingsRow] = []
    trajectories: list[ClubTrajectory] = []

    for rank, (team, st) in enumerate(ordered_teams, start=1):
        meta = get_club_meta(team)
        played = max(st["played"], 1)
        gd = st["gf"] - st["ga"]
        standings.append(
            StandingsRow(
                rank=rank,
                club_id=str(meta["club_id"]),
                team_name=team,
                short_code=str(meta["short"]),
                logo_slug=meta["logo_slug"],
                played=st["played"],
                won=st["won"],
                drawn=st["drawn"],
                lost=st["lost"],
                gf=st["gf"],
                ga=st["ga"],
                gd=gd,
                pts=st["pts"],
                ppg=round(st["pts"] / played, 2),
                elo=st["elo"],
                xg5=st["xg5"],
                form5=st["form"][-5:],
                zone=_zone_for_rank(rank, n_teams),
            )
        )
        trajectories.append(
            ClubTrajectory(
                club_id=str(meta["club_id"]),
                team_name=team,
                short_code=str(meta["short"]),
                final_rank=rank,
                final_pts=st["pts"],
                points=[TrajectoryPoint(**p) for p in traj_raw[team]],
            )
        )

    n_matches = len(m_df)
    total_goals = int(m_df["home_goals"].sum() + m_df["away_goals"].sum())
    h_cnt = int((m_df["result"] == "H").sum())
    d_cnt = int((m_df["result"] == "D").sum())
    a_cnt = int((m_df["result"] == "A").sum())

    kpis = SeasonKpi(
        season=sel_season,
        matches_played=n_matches,
        avg_goals_per_match=round(total_goals / max(n_matches, 1), 2),
        home_win_pct=round(h_cnt / max(n_matches, 1) * 100.0, 1),
        draw_pct=round(d_cnt / max(n_matches, 1) * 100.0, 1),
        away_win_pct=round(a_cnt / max(n_matches, 1) * 100.0, 1),
        leader_team=standings[0].team_name,
        leader_pts=standings[0].pts,
    )

    return LeagueOverviewResponse(
        season=sel_season,
        kpis=kpis,
        standings=standings,
        trajectories=trajectories,
    )


def get_eda_summary(store: DataStore) -> EdaResponse:
    df = store.matches
    total = len(df)
    h_all = clean_float((df["result"] == "H").mean() * 100.0) or 0.0
    d_all = clean_float((df["result"] == "D").mean() * 100.0) or 0.0
    a_all = clean_float((df["result"] == "A").mean() * 100.0) or 0.0
    g_all = clean_float((df["home_goals"] + df["away_goals"]).mean()) or 0.0

    rows: list[SeasonEdaRow] = []
    for season in sorted(df["season"].dropna().unique()):
        sub = df[df["season"] == season]
        if sub.empty:
            continue
        n = len(sub)
        hp = float((sub["result"] == "H").mean() * 100.0)
        dp = float((sub["result"] == "D").mean() * 100.0)
        ap = float((sub["result"] == "A").mean() * 100.0)
        hg = float(sub["home_goals"].mean())
        ag = float(sub["away_goals"].mean())
        rows.append(
            SeasonEdaRow(
                season=str(season),
                n_matches=n,
                home_win_pct=round(hp, 1),
                draw_pct=round(dp, 1),
                away_win_pct=round(ap, 1),
                avg_home_goals=round(hg, 2),
                avg_away_goals=round(ag, 2),
                avg_total_goals=round(hg + ag, 2),
                home_adv_pct=round(hp - ap, 1),
            )
        )

    return EdaResponse(
        total_matches=total,
        total_seasons=len(rows),
        overall_home_pct=round(h_all, 1),
        overall_draw_pct=round(d_all, 1),
        overall_away_pct=round(a_all, 1),
        overall_avg_goals=round(g_all, 2),
        seasons=rows,
    )


def get_club_detail(store: DataStore, team: str, season: str | None = None) -> ClubDetailResponse:
    team = resolve_team_name(team, store.all_teams)
    if team not in store.all_teams:
        raise ValueError(f"Không tìm thấy CLB '{team}'.")
    sel_season = season if season and season in store.seasons else store.latest_season

    m_team_season = store.matches[
        (store.matches["season"] == sel_season)
        & ((store.matches["home_team"] == team) | (store.matches["away_team"] == team))
    ].sort_values(["date", "match_id"])

    if m_team_season.empty:
        # Pick most recent season this club participated in
        m_any = store.matches[(store.matches["home_team"] == team) | (store.matches["away_team"] == team)]
        sel_season = str(m_any["season"].iloc[-1])
        m_team_season = m_any[m_any["season"] == sel_season].sort_values(["date", "match_id"])

    mf_idx = store.master_features[store.master_features["season"] == sel_season].set_index("match_id")

    won = drawn = lost = pts = 0
    latest_elo: float | None = None
    match_log: list[ClubMatchLogRow] = []

    for row in m_team_season.itertuples():
        is_home = str(row.home_team) == team
        gf = int(row.home_goals if is_home else row.away_goals)
        ga = int(row.away_goals if is_home else row.home_goals)
        opp = str(row.away_team if is_home else row.home_team)
        opp_id = str(row.away_club_id if is_home else row.home_club_id)
        if gf > ga:
            won += 1
            pts += 3
            res = "W"
        elif gf == ga:
            drawn += 1
            pts += 1
            res = "D"
        else:
            lost += 1
            res = "L"

        elo_pre = None
        xg5 = None
        mid = str(row.match_id)
        if mid in mf_idx.index:
            mr = mf_idx.loc[mid]
            if isinstance(mr, pd.DataFrame):
                mr = mr.iloc[0]
            elo_pre = clean_float(mr.get("home_elo" if is_home else "away_elo"), 1)
            xg5 = clean_float(mr.get("home_xg5" if is_home else "away_xg5"), 2)
            if elo_pre is not None:
                latest_elo = elo_pre

        match_log.append(
            ClubMatchLogRow(
                match_id=mid,
                date=str(row.date),
                venue="H" if is_home else "A",
                opponent=opp,
                opponent_id=opp_id,
                goals_for=gf,
                goals_against=ga,
                result=res,
                elo_pre=elo_pre,
                xg5=xg5,
            )
        )

    # Multi-season Elo & points history
    mf_all = store.master_features[
        (store.master_features["home_team"] == team) | (store.master_features["away_team"] == team)
    ].sort_values(["date", "match_id"])
    m_all = store.matches[
        (store.matches["home_team"] == team) | (store.matches["away_team"] == team)
    ].sort_values(["date", "match_id"])

    elo_history: list[ClubSeasonElo] = []
    for s_name in sorted(m_all["season"].unique()):
        s_m = m_all[m_all["season"] == s_name]
        s_pts = 0
        for r in s_m.itertuples():
            is_h = str(r.home_team) == team
            gf = int(r.home_goals if is_h else r.away_goals)
            ga = int(r.away_goals if is_h else r.home_goals)
            s_pts += 3 if gf > ga else (1 if gf == ga else 0)
        s_mf = mf_all[mf_all["season"] == s_name]
        end_elo: float | None = None
        if not s_mf.empty:
            for last_r in s_mf.iloc[::-1].itertuples():
                raw_v = getattr(last_r, "home_elo" if str(last_r.home_team) == team else "away_elo", None)
                v = clean_float(raw_v, 1)
                if v is not None:
                    end_elo = v
                    break
        elo_history.append(
            ClubSeasonElo(season=str(s_name), end_elo=end_elo, final_pts=s_pts, played=len(s_m))
        )

    # Venue breakdown by season (Home vs Away win %) & all-time venue summary
    all_team_seasons = sorted(m_all["season"].unique())
    venue_by_season: list[ClubVenueSeasonRow] = []
    for s_name in all_team_seasons:
        s_m = m_all[m_all["season"] == s_name]
        h_m = s_m[s_m["home_team"] == team]
        a_m = s_m[s_m["away_team"] == team]
        h_n = len(h_m)
        a_n = len(a_m)
        h_win = round(float((h_m["home_goals"] > h_m["away_goals"]).mean() * 100.0), 1) if h_n > 0 else None
        a_win = round(float((a_m["away_goals"] > a_m["home_goals"]).mean() * 100.0), 1) if a_n > 0 else None
        venue_by_season.append(
            ClubVenueSeasonRow(
                season=str(s_name),
                home_played=h_n,
                home_win_pct=h_win,
                away_played=a_n,
                away_win_pct=a_win,
            )
        )

    venue_summary: list[ClubVenueSummaryRow] = []
    for venue_label, sub, is_home_side in (
        ("Sân nhà", m_all[m_all["home_team"] == team], True),
        ("Sân khách", m_all[m_all["away_team"] == team], False),
    ):
        n_v = len(sub)
        if n_v == 0:
            continue
        gf_s = sub["home_goals"] if is_home_side else sub["away_goals"]
        ga_s = sub["away_goals"] if is_home_side else sub["home_goals"]
        venue_summary.append(
            ClubVenueSummaryRow(
                venue=venue_label,
                played=n_v,
                win_pct=round(float((gf_s > ga_s).mean() * 100.0), 1),
                draw_pct=round(float((gf_s == ga_s).mean() * 100.0), 1),
                loss_pct=round(float((gf_s < ga_s).mean() * 100.0), 1),
                avg_gf=round(float(gf_s.mean()), 2),
                avg_ga=round(float(ga_s.mean()), 2),
            )
        )

    # Cumulative points curves for up to 4 most recent seasons of this club
    season_curves: list[ClubSeasonCurve] = []
    for s_name in all_team_seasons[-4:]:
        s_m = m_all[m_all["season"] == s_name]
        cum_pts = 0
        curve_pts: list[ClubSeasonCurvePoint] = []
        for idx, r in enumerate(s_m.itertuples(), start=1):
            is_h = str(r.home_team) == team
            gf = int(r.home_goals if is_h else r.away_goals)
            ga = int(r.away_goals if is_h else r.home_goals)
            cum_pts += 3 if gf > ga else (1 if gf == ga else 0)
            curve_pts.append(ClubSeasonCurvePoint(match_number=idx, cum_pts=cum_pts))
        season_curves.append(ClubSeasonCurve(season=str(s_name), points=curve_pts))

    meta = get_club_meta(team)
    played = len(match_log)

    return ClubDetailResponse(
        club=ClubInfo(
            club_id=str(meta["club_id"]),
            team_name=team,
            short_code=str(meta["short"]),
            logo_slug=meta["logo_slug"],
            in_latest_season=team in store.latest_teams,
        ),
        season=sel_season,
        played=played,
        won=won,
        drawn=drawn,
        lost=lost,
        pts=pts,
        ppg=round(pts / max(played, 1), 2),
        latest_elo=latest_elo,
        match_log=list(reversed(match_log)),
        elo_history=elo_history,
        venue_by_season=venue_by_season,
        venue_summary=venue_summary,
        season_curves=season_curves,
    )


def get_clubs_compare(
    store: DataStore,
    teams: list[str],
    season_from: str | None = None,
    season_to: str | None = None,
) -> ClubCompareResponse:
    valid_set = set(store.all_teams)
    picked: list[str] = []
    for t in teams:
        name = resolve_team_name(t, store.all_teams)
        if name in valid_set and name not in picked:
            picked.append(name)
        if len(picked) == 4:
            break
    if not picked:
        picked = [t for t in ("Arsenal", "Liverpool", "Manchester City") if t in valid_set]
        if not picked:
            picked = store.all_teams[:3]

    all_seasons = sorted(store.seasons)
    if not all_seasons:
        return ClubCompareResponse(season_from="", season_to="", teams=[])
    s_from = season_from if season_from in all_seasons else all_seasons[max(0, len(all_seasons) - 6)]
    s_to = season_to if season_to in all_seasons else all_seasons[-1]
    if s_from > s_to:
        s_from, s_to = s_to, s_from

    series_list: list[ClubCompareSeries] = []
    for team in picked:
        meta = get_club_meta(team)
        m_team = (
            store.matches[
                (store.matches["home_team"] == team) | (store.matches["away_team"] == team)
            ]
            .sort_values(["date", "match_id"])
            .copy()
        )
        is_h = m_team["home_team"] == team
        gf = m_team["home_goals"].where(is_h, m_team["away_goals"])
        ga = m_team["away_goals"].where(is_h, m_team["home_goals"])
        m_team["pts"] = np.select([gf > ga, gf == ga], [3.0, 1.0], default=0.0)
        m_team["roll5"] = m_team.groupby("season", sort=False)["pts"].transform(
            lambda s: s.rolling(5, min_periods=1).mean()
        )
        m_sub = m_team[(m_team["season"] >= s_from) & (m_team["season"] <= s_to)]
        form5_pts = [
            ClubTimeSeriesPoint(
                date=str(r.date),
                season=str(r.season),
                value=round(float(r.roll5), 2),
            )
            for r in m_sub.itertuples()
        ]

        mf_team = store.master_features[
            (store.master_features["home_team"] == team) | (store.master_features["away_team"] == team)
        ]
        mf_sub = mf_team[(mf_team["season"] >= s_from) & (mf_team["season"] <= s_to)]
        elo_pts: list[ClubTimeSeriesPoint] = []
        for r in mf_sub.itertuples():
            val = clean_float(getattr(r, "home_elo" if str(r.home_team) == team else "away_elo", None), 1)
            if val is not None:
                elo_pts.append(
                    ClubTimeSeriesPoint(date=str(r.date), season=str(r.season), value=val)
                )

        series_list.append(
            ClubCompareSeries(
                team_name=team,
                short_code=str(meta["short"]),
                form5=form5_pts,
                elo=elo_pts,
            )
        )

    return ClubCompareResponse(season_from=s_from, season_to=s_to, teams=series_list)
