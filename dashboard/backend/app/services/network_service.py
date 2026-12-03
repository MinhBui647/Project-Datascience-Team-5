"""Link Analysis & Club Network Graph service."""
from __future__ import annotations

from ..core.store import DataStore, clean_float, clean_int, get_club_meta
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

    edges_df = (
        store.edges_alltime[store.edges_alltime["meetings"] >= min_meetings]
        if not store.edges_alltime.empty
        else store.edges_alltime
    )
    edges = [
        NetworkEdge(
            source=str(r.club_id_a),
            target=str(r.club_id_b),
            source_name=str(r.team_a),
            target_name=str(r.team_b),
            meetings=clean_int(r.meetings) or 0,
        )
        for r in edges_df.itertuples()
    ]

    if store.node_metrics_by_season.empty:
        available_seasons: list[str] = []
        selected_season = ""
        season_comparison: list[SeasonPageRankRow] = []
    else:
        available_seasons = sorted(
            store.node_metrics_by_season["season"].dropna().unique().tolist(), reverse=True
        )
        season_max_played = (
            store.node_metrics_by_season.groupby("season")["played"].max().to_dict()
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

        s_df = store.node_metrics_by_season[
            store.node_metrics_by_season["season"] == selected_season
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

    link_eval = [
        LinkEvalRow(
            model=str(r.model),
            config=str(r.config),
            label=str(r.label),
            kind=str(r.kind),
            log_loss=clean_float(r.log_loss, 4) or 0.0,
            delta=clean_float(r.delta, 4) or 0.0,
            lo=clean_float(r.lo, 4) or 0.0,
            hi=clean_float(r.hi, 4) or 0.0,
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
