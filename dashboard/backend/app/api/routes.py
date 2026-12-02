"""API v1 endpoints for KHDL Team 5 EPL Forecast Lab."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from ..core.store import DataStore, get_club_meta, get_store
from ..schemas.models import (
    ClubCompareResponse,
    ClubDetailResponse,
    ClubInfo,
    EdaResponse,
    EvaluationSummaryResponse,
    LeagueOverviewResponse,
    MetaResponse,
    NetworkGraphResponse,
    PredictRequest,
    PredictResponse,
    PredictionsPageResponse,
    QaCheckItem,
    QaReportResponse,
)
from ..services.evaluation_service import get_evaluation_summary, get_predictions
from ..services.league_service import (
    get_club_detail,
    get_clubs_compare,
    get_eda_summary,
    get_league_overview,
)
from ..services.network_service import get_network_graph
from ..services.predictor_service import predict_matchup

router = APIRouter()


def _clean_qa_items(qa_report: dict) -> tuple[int, int, list[QaCheckItem]]:
    """Filter out betting/odds checks so QA metrics reflect pure-football data only."""
    details = qa_report.get("details", {})
    items = [
        QaCheckItem(
            name=str(name),
            passed=bool(info.get("passed", False)),
            detail=str(info.get("detail", "")),
        )
        for name, info in details.items()
        if "odds" not in str(name).lower() and "bookmaker" not in str(name).lower()
    ]
    total = len(items) if items else int(qa_report.get("checks", 0))
    passed = sum(1 for item in items if item.passed) if items else int(qa_report.get("passed", 0))
    return total, passed, items


@router.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "ok", "service": "khdl-epl-forecast-lab"}


@router.get("/meta", response_model=MetaResponse)
def get_meta(store: DataStore = Depends(get_store)) -> MetaResponse:
    latest_teams = set(
        store.matches[store.matches["season"] == store.latest_season]["home_team"].unique()
    )
    season_teams: dict[str, list[str]] = {}
    for s in store.seasons:
        ts = sorted(store.matches[store.matches["season"] == s]["home_team"].unique().tolist())
        season_teams[s] = ts

    clubs: list[ClubInfo] = []
    for team in store.all_teams:
        meta = get_club_meta(team)
        clubs.append(
            ClubInfo(
                club_id=str(meta["club_id"]),
                team_name=team,
                short_code=str(meta["short"]),
                logo_slug=meta["logo_slug"],
                in_latest_season=team in latest_teams,
            )
        )

    qa = store.qa_report
    qa_checks, qa_passed, _ = _clean_qa_items(qa)
    return MetaResponse(
        project_name="EPL Forecast Lab · KHDL Nhóm 5",
        seasons=store.seasons,
        latest_season=store.latest_season,
        latest_match_date=str(store.matches["date"].max()),
        total_matches=len(store.matches),
        total_seasons=len(store.seasons),
        total_clubs=len(store.all_teams),
        test_seasons=sorted(store.predictions_test["season"].unique().tolist()),
        clubs=clubs,
        season_teams=season_teams,
        qa_passed=qa_passed,
        qa_checks=qa_checks,
        qa_warnings=len(qa.get("warnings", [])),
        model_name=str(store.run_info.get("final_model", "M3 LR 6 + lam_diff")),
    )


@router.post("/predict", response_model=PredictResponse)
def post_predict(
    payload: PredictRequest,
    store: DataStore = Depends(get_store),
) -> PredictResponse:
    return predict_matchup(store, payload)


@router.get("/predict", response_model=PredictResponse)
def get_predict(
    home_team: str = Query(...),
    away_team: str = Query(...),
    season: str | None = Query(None),
    match_id: str | None = Query(None),
    elo_delta_home: float = Query(0.0, ge=-300.0, le=300.0),
    elo_delta_away: float = Query(0.0, ge=-300.0, le=300.0),
    xg_delta_home: float = Query(0.0, ge=-1.5, le=1.5),
    xg_delta_away: float = Query(0.0, ge=-1.5, le=1.5),
    goals_delta_home: float = Query(0.0, ge=-2.0, le=2.0),
    goals_delta_away: float = Query(0.0, ge=-2.0, le=2.0),
    store: DataStore = Depends(get_store),
) -> PredictResponse:
    req = PredictRequest(
        home_team=home_team,
        away_team=away_team,
        season=season,
        match_id=match_id,
        elo_delta_home=elo_delta_home,
        elo_delta_away=elo_delta_away,
        xg_delta_home=xg_delta_home,
        xg_delta_away=xg_delta_away,
        goals_delta_home=goals_delta_home,
        goals_delta_away=goals_delta_away,
    )
    return predict_matchup(store, req)


@router.get("/league/overview", response_model=LeagueOverviewResponse)
def league_overview(
    season: str | None = Query(None),
    store: DataStore = Depends(get_store),
) -> LeagueOverviewResponse:
    return get_league_overview(store, season)


@router.get("/league/eda", response_model=EdaResponse)
def league_eda(store: DataStore = Depends(get_store)) -> EdaResponse:
    return get_eda_summary(store)


@router.get("/club/detail", response_model=ClubDetailResponse)
def club_detail(
    team: str = Query(...),
    season: str | None = Query(None),
    store: DataStore = Depends(get_store),
) -> ClubDetailResponse:
    return get_club_detail(store, team, season)


@router.get("/clubs/compare", response_model=ClubCompareResponse)
def clubs_compare(
    teams: str = Query("Arsenal,Liverpool,Manchester City"),
    season_from: str | None = Query(None),
    season_to: str | None = Query(None),
    store: DataStore = Depends(get_store),
) -> ClubCompareResponse:
    team_list = [t.strip() for t in teams.split(",") if t.strip()]
    return get_clubs_compare(store, team_list, season_from=season_from, season_to=season_to)


@router.get("/evaluation/summary", response_model=EvaluationSummaryResponse)
def evaluation_summary(store: DataStore = Depends(get_store)) -> EvaluationSummaryResponse:
    return get_evaluation_summary(store)


@router.get("/evaluation/predictions", response_model=PredictionsPageResponse)
def evaluation_predictions(
    season: str = Query("all"),
    team: str = Query(""),
    outcome: str = Query("all"),
    sort: str = Query("log_loss_desc"),
    limit: int = Query(30, ge=1, le=200),
    offset: int = Query(0, ge=0),
    store: DataStore = Depends(get_store),
) -> PredictionsPageResponse:
    return get_predictions(
        store,
        season=season,
        team=team,
        outcome=outcome,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.get("/network/graph", response_model=NetworkGraphResponse)
def network_graph(
    season: str = Query("all"),
    min_meetings: int = Query(10, ge=1, le=53),
    store: DataStore = Depends(get_store),
) -> NetworkGraphResponse:
    return get_network_graph(store, season=season, min_meetings=min_meetings)


@router.get("/qa/report", response_model=QaReportResponse)
def qa_report(store: DataStore = Depends(get_store)) -> QaReportResponse:
    qa = store.qa_report
    qa_checks, qa_passed, items = _clean_qa_items(qa)
    clean_run_info = {
        k: (str(v).replace("_no_odds", "") if k == "run_name" else v)
        for k, v in store.run_info.items()
        if "odds" not in k.lower() and "bookmaker" not in k.lower()
    }
    return QaReportResponse(
        checks=qa_checks,
        passed=qa_passed,
        failed=list(qa.get("failed", [])),
        warnings=[str(w) for w in qa.get("warnings", [])],
        run_info=clean_run_info,
        items=items,
    )
