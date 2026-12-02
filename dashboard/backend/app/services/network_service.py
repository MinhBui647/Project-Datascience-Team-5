"""Link Analysis & Club Network Graph service."""
from __future__ import annotations

from ..core.store import DataStore, get_club_meta
from ..schemas.models import (
    LinkEvalRow,
    NetworkEdge,
    NetworkGraphResponse,
    NetworkNode,
    SeasonPageRankRow,
)


def get_network_graph(
    store: DataStore,
    season: str = "all",
    min_meetings: int = 10,
) -> NetworkGraphResponse:
    nodes: list[NetworkNode] = []
    for r in store.node_metrics_alltime.itertuples():
        meta = get_club_meta(str(r.team))
        nodes.append(
            NetworkNode(
                club_id=str(r.club_id),
                team=str(r.team),
                short_code=str(meta["short"]),
                logo_slug=meta["logo_slug"],
                community=int(r.community),
                pagerank_alltime=round(float(r.pagerank_alltime), 4),
                degree_opponents=int(r.degree_opponents),
                strength_matches=int(r.strength_matches),
                seasons_in_league=int(r.seasons_in_league),
                first_season=str(r.first_season),
                last_season=str(r.last_season),
                mean_season_pagerank=round(float(r.mean_season_pagerank), 4),
            )
        )

    edges_df = store.edges_alltime[store.edges_alltime["meetings"] >= min_meetings]
    edges = [
        NetworkEdge(
            source=str(r.club_id_a),
            target=str(r.club_id_b),
            source_name=str(r.team_a),
            target_name=str(r.team_b),
            meetings=int(r.meetings),
        )
        for r in edges_df.itertuples()
    ]

    available_seasons = sorted(store.node_metrics_by_season["season"].unique().tolist(), reverse=True)
    default_season = "2025/26" if "2025/26" in available_seasons else available_seasons[0]
    selected_season = season if season in available_seasons else default_season

    s_df = store.node_metrics_by_season[
        store.node_metrics_by_season["season"] == selected_season
    ].sort_values("rank_points")

    season_comparison = [
        SeasonPageRankRow(
            team=str(r.team),
            club_id=str(r.club_id),
            season=str(r.season),
            played=int(r.played),
            pts=int(r.pts),
            gd=int(r.gd),
            pagerank=round(float(r.pagerank), 4),
            rank_points=int(r.rank_points),
            rank_pagerank=int(r.rank_pagerank),
            rank_gap=int(r.rank_gap),
        )
        for r in s_df.itertuples()
    ]

    link_eval = [
        LinkEvalRow(
            model=str(r.model),
            config=str(r.config),
            label=str(r.label),
            kind=str(r.kind),
            log_loss=round(float(r.log_loss), 4),
            delta=round(float(r.delta), 4),
            lo=round(float(r.lo), 4),
            hi=round(float(r.hi), 4),
        )
        for r in store.link_eval_summary.itertuples()
        if "odds" not in str(r.config).lower()
        and "kèo" not in str(r.label).lower()
        and "bookmaker" not in str(r.label).lower()
    ]

    return NetworkGraphResponse(
        summary=store.network_summary,
        available_seasons=available_seasons,
        selected_season=selected_season,
        min_meetings=min_meetings,
        nodes=nodes,
        edges=edges,
        season_comparison=season_comparison,
        link_evaluation=link_eval,
    )
