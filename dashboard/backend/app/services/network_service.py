"""Link Analysis & Club Network Graph service."""
from __future__ import annotations

import re

import numpy as np
import pandas as pd

from ..core.config import LINK_DIR
from ..core.store import DataStore, clean_float, clean_int, get_club_meta
from ..schemas.models import (
    ClubStrengthPoint,
    GraphEloCorrelation,
    GraphEloOverlapResponse,
    GraphEloPoint,
    LinkEvalRow,
    NetworkCommunity,
    NetworkEdge,
    NetworkGraphResponse,
    NetworkNode,
    NotableSeasonRow,
    RivalryRow,
    SeasonPageRankRow,
    SeasonStoryRow,
)

# Graph features compared against elo_diff (same 5 columns used in the H10 experiment)
GRAPH_VS_ELO_FEATURES: list[tuple[str, str]] = [
    ("gr_pagerank_log_ratio", "PageRank (log tỷ số)"),
    ("gr_common_opp_diff", "Đối thủ chung (chênh lệch)"),
    ("gr_trans2_diff", "Bắc cầu 2 bước (chênh lệch)"),
    ("gr_h2h_share", "Đối đầu trực tiếp (tỷ lệ điểm)"),
    ("gr_h2h_gd", "Đối đầu trực tiếp (hiệu số)"),
]
SCATTER_MAX_POINTS = 2500
# A season counts as complete when some club played all 38 rounds (2003/04 and 2004/05
# are missing matches in the source data, so they are left out like in the report).
FULL_SEASON_MIN_PLAYED = 38
NOTABLE_GAPS_PER_SIDE = 3
RIVALRY_MIN_MEETINGS = 20
RIVALRY_ROWS = 5

NODE_COLUMNS = ["club_id", "team", "community", "pagerank_alltime", "degree_opponents", "strength_matches", "seasons_in_league", "first_season", "last_season", "mean_season_pagerank"]
SEASON_COLUMNS = ["team", "club_id", "season", "played", "pts", "gd", "pagerank", "rank_points", "rank_pagerank", "rank_gap"]
PAIR_COLUMNS = ["club_id_a", "club_id_b", "team_a", "team_b", "meetings", "wins_a", "wins_b", "draws", "points_share_a", "lopsidedness"]


def _finite_frame(df: pd.DataFrame, required: list[str], numeric: tuple[str, ...] = ()) -> pd.DataFrame:
    """Treat unavailable artifacts as empty and omit non-finite numeric rows."""
    if not set(required).issubset(df.columns):
        return pd.DataFrame(columns=required)
    work = df.dropna(subset=required).copy()
    for col in numeric:
        work[col] = pd.to_numeric(work[col], errors="coerce")
    return work[np.isfinite(work[list(numeric)]).all(axis=1)] if numeric else work


def _season_frame(df: pd.DataFrame) -> pd.DataFrame:
    return _finite_frame(df, SEASON_COLUMNS, tuple(SEASON_COLUMNS[3:]))


def read_link_eval_n_matches() -> int | None:
    """Number of matches in the rolling-origin evaluation (from link_analysis/results/evaluation.txt)."""
    path = LINK_DIR / "evaluation.txt"
    if not path.exists():
        return None
    m = re.search(r"\(n\s*=\s*(\d+)\s*trận\)", path.read_text(encoding="utf-8"))
    return int(m.group(1)) if m else None


_SECTION_MODEL = {"Gradient Boosting": "hgb", "Logistic Regression": "logreg"}


def read_link_eval_baselines() -> dict[str, float]:
    """Reference log loss (85 features) of the main rolling-origin run per model, from evaluation.txt.

    evaluation_summary.csv stores only rounded deltas, so log_loss - delta can be off by 0.0001.
    """
    path = LINK_DIR / "evaluation.txt"
    if not path.exists():
        return {}
    out: dict[str, float] = {}
    model: str | None = None
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("==="):
            model = None
            head = line.strip("= ").split("|")
            if len(head) == 2 and head[1].strip().startswith("rolling"):
                name = head[0].split("(")[0].strip()
                model = _SECTION_MODEL.get(name)
        elif model and "(tham chiếu)" in line and model not in out:
            m = re.search(r"(\d+\.\d+)", line)
            if m:
                out[model] = float(m.group(1))
    return out


def read_link_eval_no_odds() -> dict[str, dict[str, float]]:
    """Pure-football H10 rolling-origin results ('kịch bản không kèo') per model from evaluation.txt."""
    path = LINK_DIR / "evaluation.txt"
    if not path.exists():
        return {}
    out: dict[str, dict[str, float]] = {}
    model: str | None = None
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("==="):
            model = None
            if "kịch bản không kèo" in line.lower():
                head = line.strip("= ").split("|")
                name = head[0].split("(")[0].strip()
                model = _SECTION_MODEL.get(name)
                if model and model not in out:
                    out[model] = {}
        elif model:
            if "(tham chiếu)" in line and "ll_base" not in out[model]:
                m = re.search(r"(\d+\.\d+)", line)
                if m:
                    out[model]["ll_base"] = float(m.group(1))
            elif "+ đồ thị" in line and "ll_new" not in out[model]:
                m_ll = re.search(r"(\d+\.\d+)", line)
                m_ci = re.search(
                    r"([+-]?\d+\.\d+)\s*\[\s*([+-]?\d+\.\d+)\s*,\s*([+-]?\d+\.\d+)\s*\]",
                    line,
                )
                if m_ll:
                    out[model]["ll_new"] = float(m_ll.group(1))
                if m_ci:
                    out[model]["delta"] = float(m_ci.group(1))
                    out[model]["lo"] = float(m_ci.group(2))
                    out[model]["hi"] = float(m_ci.group(3))
    return {
        k: v
        for k, v in out.items()
        if {"ll_base", "ll_new", "delta", "lo", "hi"}.issubset(v.keys())
    }


def _season_year(season: str) -> int | None:
    try:
        return int(str(season)[:4])
    except ValueError:
        return None


def _describe_communities(store: DataStore) -> list[NetworkCommunity]:
    """Describe Louvain communities from data instead of hard-coded labels.

    On the EPL graph the split mostly follows *when* clubs were in the league
    (clubs that coexisted play each other most), so the label states the
    interquartile range of the seasons its members played.
    """
    nodes = _finite_frame(store.node_metrics_alltime, NODE_COLUMNS, ("community", "seasons_in_league"))
    if nodes.empty:
        return []
    by_season = _season_frame(store.node_metrics_by_season)
    out: list[NetworkCommunity] = []
    for cid, grp in nodes.groupby("community"):
        first_years = [y for y in (_season_year(s) for s in grp["first_season"]) if y is not None]
        last_years = [y for y in (_season_year(s) for s in grp["last_season"]) if y is not None]
        label = f"Nhóm nhỏ ({len(grp)} CLB)"
        if len(grp) >= 5 and not by_season.empty:
            years = [
                y
                for y in (
                    _season_year(s)
                    for s in by_season[by_season["club_id"].isin(grp["club_id"])]["season"]
                )
                if y is not None
            ]
            if years:
                q1, q3 = np.percentile(years, [25, 75])
                label = f"Chủ yếu mùa {int(q1)}–{int(q3)}"
        out.append(
            NetworkCommunity(
                id=int(cid),
                size=int(len(grp)),
                label=label,
                median_first_season=str(int(np.median(first_years))) if first_years else "",
                median_last_season=str(int(np.median(last_years))) if last_years else "",
                median_seasons=round(float(grp["seasons_in_league"].median()), 1),
                members=grp.sort_values("pagerank_alltime", ascending=False)["team"].astype(str).tolist(),
            )
        )
    return sorted(out, key=lambda c: c.id)


def _pair_records(store: DataStore) -> dict[tuple[str, str], tuple[int, int, int, float | None]]:
    """(club_a, club_b) -> (wins_a, wins_b, draws, points_share_a), stored for both orientations."""
    pairs = _finite_frame(store.notable_pairs, PAIR_COLUMNS, ("points_share_a", "lopsidedness"))
    records: dict[tuple[str, str], tuple[int, int, int, float | None]] = {}
    if pairs.empty:
        return records
    for r in pairs.itertuples():
        a, b = str(r.club_id_a), str(r.club_id_b)
        wa, wb, d = clean_int(r.wins_a) or 0, clean_int(r.wins_b) or 0, clean_int(r.draws) or 0
        share_a = clean_float(r.points_share_a, 4)
        records[(a, b)] = (wa, wb, d, share_a)
        records[(b, a)] = (wb, wa, d, None if share_a is None else round(1 - share_a, 4))
    return records


def _notable_seasons(by_season: pd.DataFrame) -> tuple[list[NotableSeasonRow], int, int]:
    """Club-seasons where PageRank and the table disagree most, plus champion agreement.

    Returns (rows, number of complete seasons, champions that also topped PageRank).
    rank_gap = rank_points - rank_pagerank, so a positive gap means PageRank ranks the
    club higher than the table does.
    """
    by_season = _season_frame(by_season)
    if by_season.empty:
        return [], 0, 0
    max_played = by_season.groupby("season")["played"].max()
    full = sorted(max_played[max_played >= FULL_SEASON_MIN_PLAYED].index.tolist())
    df = by_season[by_season["season"].isin(full)].copy()
    if df.empty:
        return [], 0, 0

    def row(r: object, kind: str) -> NotableSeasonRow:
        return NotableSeasonRow(
            season=str(r.season),
            team=str(r.team),
            club_id=str(r.club_id),
            pts=clean_int(r.pts) or 0,
            rank_points=clean_int(r.rank_points) or 0,
            rank_pagerank=clean_int(r.rank_pagerank) or 0,
            rank_gap=clean_int(r.rank_gap) or 0,
            kind=kind,
        )

    champions = df[df["rank_points"] == 1]
    misses = champions[champions["rank_pagerank"] != 1].sort_values("season")
    rows = [row(r, "champion_not_top") for r in misses.itertuples()]
    by_gap = df.sort_values(["rank_gap", "season"], ascending=[False, True])
    rows += [row(r, "pagerank_higher") for r in by_gap.head(NOTABLE_GAPS_PER_SIDE).itertuples()]
    by_gap = df.sort_values(["rank_gap", "season"], ascending=[True, True])
    rows += [row(r, "pagerank_lower") for r in by_gap.head(NOTABLE_GAPS_PER_SIDE).itertuples()]
    return rows, len(full), int((champions["rank_pagerank"] == 1).sum())


def _season_story(by_season: pd.DataFrame) -> list[SeasonStoryRow]:
    """Per-season coverage, network leader, table leader and rank agreement.

    status: "full" when some club played 38 rounds, "in_progress" for the latest
    season when it is still short of that, "partial_source" for earlier seasons
    whose source data is missing matches (2003/04, 2004/05).
    """
    if by_season.empty:
        return []
    seasons = sorted(by_season["season"].unique())
    latest = seasons[-1]
    rows: list[SeasonStoryRow] = []
    for season in seasons:
        df = by_season[by_season["season"] == season]
        max_played = int(df["played"].max())
        if max_played >= FULL_SEASON_MIN_PLAYED:
            status = "full"
        elif season == latest:
            status = "in_progress"
        else:
            status = "partial_source"
        spearman = None
        if len(df) >= 3:
            rho = df["rank_points"].corr(df["rank_pagerank"], method="spearman")
            spearman = clean_float(rho, 4)
        pr_top = df.sort_values("rank_pagerank").iloc[0]
        leader = df.sort_values("rank_points").iloc[0]
        rows.append(
            SeasonStoryRow(
                season=str(season),
                matches=int(df["played"].sum()) // 2,
                clubs=int(df["team"].nunique()),
                max_played=max_played,
                status=status,
                spearman=spearman,
                pr_top_team=str(pr_top["team"]),
                pr_top_club_id=str(pr_top["club_id"]),
                leader_team=str(leader["team"]),
                leader_club_id=str(leader["club_id"]),
                leader_pr_rank=clean_int(leader["rank_pagerank"]) or 0,
            )
        )
    return rows


def _rivalry_extremes(pairs: pd.DataFrame) -> tuple[list[RivalryRow], list[RivalryRow]]:
    """Most one-sided and most balanced head-to-heads among pairs that met often."""
    pairs = _finite_frame(pairs, PAIR_COLUMNS, ("meetings", "points_share_a", "lopsidedness"))
    if pairs.empty:
        return [], []
    df = pairs[pairs["meetings"] >= RIVALRY_MIN_MEETINGS].copy()
    if df.empty:
        return [], []

    def row(r: object) -> RivalryRow:
        share = float(r.points_share_a)
        flip = share < 0.5
        return RivalryRow(
            team_a=str(r.team_b if flip else r.team_a),
            club_id_a=str(r.club_id_b if flip else r.club_id_a),
            team_b=str(r.team_a if flip else r.team_b),
            club_id_b=str(r.club_id_a if flip else r.club_id_b),
            meetings=clean_int(r.meetings) or 0,
            wins_a=clean_int(r.wins_b if flip else r.wins_a) or 0,
            wins_b=clean_int(r.wins_a if flip else r.wins_b) or 0,
            draws=clean_int(r.draws) or 0,
            points_share_a=round(1 - share if flip else share, 4),
        )

    one_sided = df.sort_values(["lopsidedness", "meetings"], ascending=[False, False])
    balanced = df.sort_values(["lopsidedness", "meetings"], ascending=[True, False])
    return (
        [row(r) for r in one_sided.head(RIVALRY_ROWS).itertuples()],
        [row(r) for r in balanced.head(RIVALRY_ROWS).itertuples()],
    )


def get_network_graph(
    store: DataStore,
    season: str = "all",
    min_meetings: int = 10,
) -> NetworkGraphResponse:
    nodes: list[NetworkNode] = []
    for r in _finite_frame(store.node_metrics_alltime, NODE_COLUMNS).itertuples():
        meta = get_club_meta(str(r.team))
        nodes.append(
            NetworkNode(
                club_id=str(r.club_id),
                team=str(r.team),
                short_code=str(meta["short"]),
                logo_slug=meta["logo_slug"],
                community=clean_int(r.community) or 0,
                pagerank_alltime=clean_float(r.pagerank_alltime, 4) or 0.0,
                degree_opponents=clean_int(r.degree_opponents) or 0,
                strength_matches=clean_int(r.strength_matches) or 0,
                seasons_in_league=clean_int(r.seasons_in_league) or 0,
                first_season=str(r.first_season),
                last_season=str(r.last_season),
                mean_season_pagerank=clean_float(r.mean_season_pagerank, 4) or 0.0,
            )
        )

    edges_df = _finite_frame(store.edges_alltime, ["club_id_a", "club_id_b", "team_a", "team_b", "meetings"], ("meetings",))
    edges_df = edges_df[edges_df["meetings"] >= min_meetings]
    pair_records = _pair_records(store)
    edges: list[NetworkEdge] = []
    for r in edges_df.itertuples():
        a, b = str(r.club_id_a), str(r.club_id_b)
        wa, wb, d, share_a = pair_records.get((a, b), (0, 0, 0, None))
        edges.append(
            NetworkEdge(
                source=a,
                target=b,
                source_name=str(r.team_a),
                target_name=str(r.team_b),
                meetings=clean_int(r.meetings) or 0,
                wins_source=wa,
                wins_target=wb,
                draws=d,
                points_share_source=share_a,
            )
        )

    season_df = _season_frame(store.node_metrics_by_season)
    if season_df.empty:
        available_seasons: list[str] = []
        selected_season = ""
        season_comparison: list[SeasonPageRankRow] = []
    else:
        available_seasons = sorted(
            season_df["season"].dropna().unique().tolist(), reverse=True
        )
        season_max_played = (
            season_df.groupby("season")["played"].max().to_dict()
        )
        default_season = (
            next(
                (s for s in available_seasons if (clean_int(season_max_played.get(s)) or 0) >= 30),
                available_seasons[0],
            )
            if available_seasons
            else ""
        )
        selected_season = season if season in available_seasons else default_season

        s_df = season_df[
            season_df["season"] == selected_season
        ].sort_values("rank_points")

        season_comparison = [
            SeasonPageRankRow(
                team=str(r.team),
                club_id=str(r.club_id),
                season=str(r.season),
                played=clean_int(r.played) or 0,
                pts=clean_int(r.pts) or 0,
                gd=clean_int(r.gd) or 0,
                pagerank=clean_float(r.pagerank, 4) or 0.0,
                rank_points=clean_int(r.rank_points) or 0,
                rank_pagerank=clean_int(r.rank_pagerank) or 0,
                rank_gap=clean_int(r.rank_gap) or 0,
            )
            for r in s_df.itertuples()
        ]

    baselines = read_link_eval_baselines()
    no_odds = read_link_eval_no_odds()
    link_eval: list[LinkEvalRow] = []
    for r in _finite_frame(store.link_eval_summary, ["model", "config", "label", "kind", "log_loss", "delta", "lo", "hi"], ("log_loss", "delta", "lo", "hi")).itertuples():
        if (
            "odds" in str(r.config).lower()
            or "kèo" in str(r.label).lower()
            or "bookmaker" in str(r.label).lower()
        ):
            continue
        m_key = str(r.model)
        pure = no_odds.get(m_key)
        ll_val = clean_float(r.log_loss, 4) or 0.0
        delta_val = clean_float(r.delta, 4) or 0.0
        lo_val = clean_float(r.lo, 4) or 0.0
        hi_val = clean_float(r.hi, 4) or 0.0
        base_ll = baselines.get(m_key) or clean_float(float(r.log_loss) - float(r.delta), 4)
        cfg_str = str(r.config)
        if pure is not None:
            pure_base = pure["ll_base"]
            if str(r.kind) == "graph":
                ll_val = round(pure["ll_new"], 4)
                delta_val = round(pure["delta"], 4)
                lo_val = round(pure["lo"], 4)
                hi_val = round(pure["hi"], 4)
                base_ll = round(pure_base, 4)
                cfg_str = "82 đặc trưng thuần bóng đá + đồ thị"
            elif base_ll is not None:
                base_ll = round(pure_base, 4)
                delta_val = round(ll_val - pure_base, 4)
                # Paired bootstrap intervals cannot be translated to a new
                # baseline without the underlying per-match paired losses.
                lo_val = hi_val = None
        link_eval.append(
            LinkEvalRow(
                model=m_key,
                config=cfg_str.replace("85", "82") if pure is not None else cfg_str,
                label=str(r.label).replace("85", "82") if pure is not None else str(r.label),
                kind=str(r.kind),
                log_loss=ll_val,
                delta=delta_val,
                lo=lo_val,
                hi=hi_val,
                base_log_loss=base_ll,
            )
        )

    notable_seasons, full_seasons, champions_top = _notable_seasons(season_df)
    lopsided_pairs, balanced_pairs = _rivalry_extremes(store.notable_pairs)
    season_story = _season_story(season_df)

    return NetworkGraphResponse(
        summary=store.network_summary,
        available_seasons=available_seasons,
        selected_season=selected_season,
        min_meetings=min_meetings,
        nodes=nodes,
        edges=edges,
        season_comparison=season_comparison,
        link_evaluation=link_eval,
        communities=_describe_communities(store),
        link_eval_n_matches=read_link_eval_n_matches(),
        notable_seasons=notable_seasons,
        full_seasons=full_seasons,
        champions_top_pagerank=champions_top,
        lopsided_pairs=lopsided_pairs,
        balanced_pairs=balanced_pairs,
        season_story=season_story,
    )


def get_graph_elo_overlap(store: DataStore, team: str = "Arsenal") -> GraphEloOverlapResponse:
    """How much the pre-match graph features (gr_*) overlap with Elo (supports H10).

    Every value comes from master_features.csv, i.e. features computed strictly
    from matches before kick-off; nothing here uses the match result.
    """
    mf = store.master_features
    needed = {"elo_diff", "home_elo", "away_elo", "gr_pagerank_home", "gr_pagerank_away"}
    if mf.empty or not needed.issubset(mf.columns):
        return GraphEloOverlapResponse(
            n_matches=0, correlations=[], scatter=[], team=team, available_teams=[], trajectory=[]
        )

    correlations: list[GraphEloCorrelation] = []
    for col, label in GRAPH_VS_ELO_FEATURES:
        if col not in mf.columns:
            continue
        pair = mf[["elo_diff", col]].apply(pd.to_numeric, errors="coerce").dropna()
        if len(pair) < 3:
            continue
        r = clean_float(pair["elo_diff"].corr(pair[col]), 3)
        if r is not None:
            correlations.append(GraphEloCorrelation(feature=col, label=label, r=r, n=int(len(pair))))

    sc = (
        mf[["elo_diff", "gr_pagerank_log_ratio"]].apply(pd.to_numeric, errors="coerce").dropna()
        if "gr_pagerank_log_ratio" in mf.columns
        else pd.DataFrame(columns=["elo_diff", "gr_pagerank_log_ratio"])
    )
    step = max(1, int(np.ceil(len(sc) / SCATTER_MAX_POINTS)))
    scatter = [
        GraphEloPoint(
            elo_diff=round(float(r.elo_diff), 1),
            pagerank_log_ratio=round(float(r.gr_pagerank_log_ratio), 3),
        )
        for r in sc.iloc[::step].itertuples()
    ]

    available_teams = sorted(set(mf["home_team"].dropna().astype(str)) | set(mf["away_team"].dropna().astype(str)))
    if team not in available_teams and available_teams:
        team = "Arsenal" if "Arsenal" in available_teams else available_teams[0]

    club = mf[(mf["home_team"] == team) | (mf["away_team"] == team)]
    trajectory: list[ClubStrengthPoint] = []
    for r in club.itertuples():
        is_home = str(r.home_team) == team
        trajectory.append(
            ClubStrengthPoint(
                date=str(r.date),
                season=str(r.season),
                opponent=str(r.away_team if is_home else r.home_team),
                venue="H" if is_home else "A",
                elo=clean_float(r.home_elo if is_home else r.away_elo, 1),
                pagerank=clean_float(r.gr_pagerank_home if is_home else r.gr_pagerank_away, 3),
            )
        )

    n_total = int(len(mf))
    return GraphEloOverlapResponse(
        n_matches=int(len(sc)),
        n_total=n_total,
        n_missing_pagerank=n_total - int(len(sc)),
        correlations=correlations,
        scatter=scatter,
        team=team,
        available_teams=available_teams,
        trajectory=trajectory,
    )
