"""API v1 endpoints for KHDL Team 5 EPL Forecast Lab."""
from __future__ import annotations

import hmac
import os
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from ..core.store import (
    _REFRESH_LOCK,
    DataStore,
    get_club_meta,
    get_store,
    is_syncing,
    reload_store,
    set_syncing,
)
from ..schemas.models import (
    ClubCompareResponse,
    ClubDetailResponse,
    ClubInfo,
    DataRefreshResponse,
    DataVersionResponse,
    DeepEvaluationResponse,
    EdaResponse,
    EvaluationSummaryResponse,
    LeagueOverviewResponse,
    LeagueTacticalMapResponse,
    MetaResponse,
    GraphEloOverlapResponse,
    NetworkGraphResponse,
    PredictRequest,
    PredictResponse,
    PredictionsPageResponse,
    QaCheckItem,
    QaReportResponse,
    TacticalMatchupResponse,
)
from ..services.deep_evaluation_service import get_deep_evaluation
from ..services.evaluation_service import get_evaluation_summary, get_predictions
from ..services.league_service import (
    get_club_detail,
    get_clubs_compare,
    get_eda_summary,
    get_league_overview,
)
from ..services.live_sync_service import get_sync_status, sync_live_matches
from ..services.network_service import get_graph_elo_overlap, get_network_graph
from ..services.predictor_service import predict_matchup
from ..services.tactical_service import get_league_tactical_map, get_tactical_matchup

from .eda_routes import router as eda_router
from .readiness_routes import router as readiness_router
from .system_routes import router as system_router

router = APIRouter()
router.include_router(eda_router)
router.include_router(readiness_router)
router.include_router(system_router)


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
    clubs: list[ClubInfo] = []
    for team in store.all_teams:
        meta = get_club_meta(team)
        clubs.append(
            ClubInfo(
                club_id=str(meta["club_id"]),
                team_name=team,
                short_code=str(meta["short"]),
                logo_slug=meta["logo_slug"],
                in_latest_season=team in store.latest_teams,
            )
        )

    qa = store.qa_report
    qa_checks, qa_passed, _ = _clean_qa_items(qa)
    latest_date = str(store.matches["date"].max()) if not store.matches.empty else ""
    test_seasons = (
        sorted(store.predictions_test["season"].dropna().unique().tolist())
        if not store.predictions_test.empty and "season" in store.predictions_test.columns
        else []
    )
    sync_info = get_sync_status()
    return MetaResponse(
        project_name="EPL Forecast Lab · KHDL Nhóm 5",
        seasons=store.seasons,
        first_season=store.first_season,
        latest_season=store.latest_season,
        latest_match_date=latest_date,
        total_matches=len(store.matches),
        latest_season_matches=store.latest_season_matches,
        total_seasons=len(store.seasons),
        total_clubs=len(store.all_teams),
        n_test_matches=store.n_test_matches,
        test_seasons=test_seasons,
        clubs=clubs,
        season_teams=store.season_teams,
        qa_passed=qa_passed,
        qa_checks=qa_checks,
        qa_warnings=len(qa.get("warnings", [])),
        model_name=str(store.run_info.get("final_model", "M3 LR 6 + lam_diff")),
        data_mtime=store.data_mtime,
        loaded_at=store.loaded_at,
        data_version=store.version,
        last_sync_at=str(sync_info.get("last_sync_at", "")),
        sync_source=str(sync_info.get("sync_source", "")),
    )


@router.get("/data/version", response_model=DataVersionResponse)
def get_data_version(store: DataStore = Depends(get_store)) -> DataVersionResponse:
    latest_date = str(store.matches["date"].max()) if not store.matches.empty else ""
    sync_info = get_sync_status()
    return DataVersionResponse(
        data_version=store.version,
        latest_season=store.latest_season,
        latest_match_date=latest_date,
        total_matches=len(store.matches),
        latest_season_matches=store.latest_season_matches,
        n_test_matches=store.n_test_matches,
        data_mtime=store.data_mtime,
        loaded_at=store.loaded_at,
        is_syncing=is_syncing(),
        last_sync_at=str(sync_info.get("last_sync_at", "")),
        sync_source=str(sync_info.get("sync_source", "")),
    )


@router.post("/data/refresh", response_model=DataRefreshResponse)
def refresh_data(
    request: Request,
    sync_hf: bool = Query(False),
    live: bool = Query(True),
) -> DataRefreshResponse:
    expected_key = os.getenv("REFRESH_API_KEY", "").strip()
    if expected_key:
        provided = request.headers.get("X-Refresh-Token", "").strip()
        if not hmac.compare_digest(provided, expected_key):
            raise HTTPException(status_code=403, detail="Thiếu hoặc sai X-Refresh-Token.")

    if not _REFRESH_LOCK.acquire(blocking=False):
        raise HTTPException(status_code=409, detail="Đang có tiến trình làm mới dữ liệu khác, vui lòng thử lại sau.")

    synced_from_hf = False
    live_changed = False
    sync_failed = False
    live_res: dict | None = None
    msg = "Đã nạp lại dữ liệu mới nhất từ thư mục clean/."
    try:
        if sync_hf:
            set_syncing(True)
            try:
                from run_pipeline import stage0_sync_clean_from_hf

                stage0_sync_clean_from_hf(force=True)
                synced_from_hf = True
                msg = "Đã đồng bộ clean/ mới nhất từ Hugging Face và nạp lại dữ liệu."
            except Exception as exc:
                sync_failed = True
                msg = f"Không đồng bộ được từ Hugging Face ({type(exc).__name__}); đã nạp lại dữ liệu cục bộ."
            finally:
                set_syncing(False)

        if live:
            set_syncing(True)
            try:
                live_res = sync_live_matches(force_rebuild=False)
                live_changed = live_res.get("added_matches", 0) > 0 or live_res.get("updated_matches", 0) > 0
            except Exception as exc:
                sync_failed = True
                msg = f"Không kéo được dữ liệu trực tuyến ({type(exc).__name__}); đã nạp lại bản cục bộ."
            finally:
                set_syncing(False)

        store = reload_store()
    finally:
        _REFRESH_LOCK.release()

    latest_date = str(store.matches["date"].max()) if not store.matches.empty else ""
    sync_info = get_sync_status()
    if live_res is not None and not sync_failed:
        added_n = int(live_res.get("added_matches", 0))
        updated_n = int(live_res.get("updated_matches", 0))
        if added_n > 0 or updated_n > 0:
            msg = f"Đã đồng bộ {added_n} trận mới (cập nhật {updated_n} trận) tới ngày {latest_date}."
        else:
            msg = f"Dữ liệu đã ở trạng thái mới nhất tới {latest_date} ({store.latest_season_matches} trận mùa {store.latest_season})."

    any_synced = synced_from_hf or live_changed
    status = "synced_and_reloaded" if any_synced else ("sync_failed_local_reloaded" if sync_failed else "reloaded")
    return DataRefreshResponse(
        status=status,
        synced_from_hf=synced_from_hf,
        latest_season=store.latest_season,
        latest_match_date=latest_date,
        total_matches=len(store.matches),
        latest_season_matches=store.latest_season_matches,
        n_test_matches=store.n_test_matches,
        data_mtime=store.data_mtime,
        loaded_at=store.loaded_at,
        data_version=store.version,
        last_sync_at=str(sync_info.get("last_sync_at", "")),
        sync_source=str(sync_info.get("sync_source", "")),
        message=msg,
    )


@router.post("/predict", response_model=PredictResponse)
def post_predict(
    payload: PredictRequest,
    store: DataStore = Depends(get_store),
) -> PredictResponse:
    return predict_matchup(store, payload)


@router.get("/predict", response_model=PredictResponse)
def get_predict(
    home_team: str = Query(..., min_length=1, max_length=100),
    away_team: str = Query(..., min_length=1, max_length=100),
    season: str | None = Query(None, max_length=16),
    match_id: str | None = Query(None, max_length=128),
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
    season: str | None = Query(None, max_length=16),
    store: DataStore = Depends(get_store),
) -> LeagueOverviewResponse:
    return get_league_overview(store, season)


@router.get("/league/eda", response_model=EdaResponse)
def league_eda(store: DataStore = Depends(get_store)) -> EdaResponse:
    return get_eda_summary(store)


@router.get("/club/detail", response_model=ClubDetailResponse)
def club_detail(
    team: str = Query(..., max_length=100),
    season: str | None = Query(None, max_length=16),
    store: DataStore = Depends(get_store),
) -> ClubDetailResponse:
    return get_club_detail(store, team, season)


@router.get("/clubs/compare", response_model=ClubCompareResponse)
def clubs_compare(
    teams: str = Query("Arsenal,Liverpool,Manchester City", max_length=403),
    season_from: str | None = Query(None, max_length=16),
    season_to: str | None = Query(None, max_length=16),
    store: DataStore = Depends(get_store),
) -> ClubCompareResponse:
    team_list = [t.strip() for t in teams.split(",") if t.strip()]
    if len(team_list) > 4:
        raise HTTPException(status_code=422, detail="Chỉ được so sánh tối đa 4 CLB.")
    return get_clubs_compare(store, team_list, season_from=season_from, season_to=season_to)


@router.get("/evaluation/summary", response_model=EvaluationSummaryResponse)
def evaluation_summary(store: DataStore = Depends(get_store)) -> EvaluationSummaryResponse:
    return get_evaluation_summary(store)


@router.get("/evaluation/deep", response_model=DeepEvaluationResponse)
def evaluation_deep(store: DataStore = Depends(get_store)) -> DeepEvaluationResponse:
    return get_deep_evaluation(store)


@router.get("/tactical/matchup", response_model=TacticalMatchupResponse)
def tactical_matchup(
    home_team: str = Query(..., min_length=1, max_length=100),
    away_team: str = Query(..., min_length=1, max_length=100),
    season: str | None = Query(None, max_length=16),
    match_id: str | None = Query(None, max_length=128),
    store: DataStore = Depends(get_store),
) -> TacticalMatchupResponse:
    return get_tactical_matchup(
        store,
        home_team=home_team,
        away_team=away_team,
        season=season,
        match_id=match_id,
    )


@router.get("/tactical/league-map", response_model=LeagueTacticalMapResponse)
def tactical_league_map(
    season: str | None = Query(None, max_length=16),
    store: DataStore = Depends(get_store),
) -> LeagueTacticalMapResponse:
    return get_league_tactical_map(store, season=season)


@router.get("/evaluation/predictions", response_model=PredictionsPageResponse)
def evaluation_predictions(
    season: str = Query("all", max_length=16),
    team: str = Query("", max_length=100),
    outcome: str = Query("all", max_length=32),
    sort: str = Query("log_loss_desc", max_length=32),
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
    season: str = Query("all", max_length=16),
    min_meetings: int = Query(10, ge=1, le=200),
    store: DataStore = Depends(get_store),
) -> NetworkGraphResponse:
    return get_network_graph(store, season=season, min_meetings=min_meetings)


@router.get("/network/elo-overlap", response_model=GraphEloOverlapResponse)
def network_elo_overlap(
    team: str = Query("Arsenal", max_length=100),
    store: DataStore = Depends(get_store),
) -> GraphEloOverlapResponse:
    return get_graph_elo_overlap(store, team=team)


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
