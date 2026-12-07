"""API v1 routes for Training_ML_Hethong 6-module system outputs."""
from __future__ import annotations

from fastapi import APIRouter, Query

from ..schemas.system import (
    SystemClubIntelResponse,
    SystemMatchPrepResponse,
    SystemPredictionsResponse,
    SystemSeasonSimResponse,
    SystemTrackRecordResponse,
)
from ..services.system_service import (
    get_system_club_intel,
    get_system_match_prep,
    get_system_predictions,
    get_system_season_simulation,
    get_system_track_record,
)

router = APIRouter(tags=["System"])


@router.get("/system/predictions", response_model=SystemPredictionsResponse)
def system_predictions(
    home: str | None = Query(None, max_length=100),
    away: str | None = Query(None, max_length=100),
) -> SystemPredictionsResponse:
    return get_system_predictions(home=home, away=away)


@router.get("/system/match-prep", response_model=SystemMatchPrepResponse)
def system_match_prep(
    home: str | None = Query(None, max_length=100),
    away: str | None = Query(None, max_length=100),
    match_id: str | None = Query(None, max_length=128),
) -> SystemMatchPrepResponse:
    return get_system_match_prep(home=home, away=away, match_id=match_id)


@router.get("/system/season-simulation", response_model=SystemSeasonSimResponse)
def system_season_simulation() -> SystemSeasonSimResponse:
    return get_system_season_simulation()


@router.get("/system/club-intel", response_model=SystemClubIntelResponse)
def system_club_intel() -> SystemClubIntelResponse:
    return get_system_club_intel()


@router.get("/system/track-record", response_model=SystemTrackRecordResponse)
def system_track_record() -> SystemTrackRecordResponse:
    return get_system_track_record()
