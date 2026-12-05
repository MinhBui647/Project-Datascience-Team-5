"""API routes for the TV6 pre-match analyst page (/phan-tich-truoc-tran).

Mounted in main.py under /api/v1/tv6. Kept in its own router so it does not touch the shared
routes.py.
"""
from __future__ import annotations

from fastapi import APIRouter, Query

from ..schemas.tv6 import Tv6FixturesResponse, Tv6PrematchResponse
from ..services.tv6_prematch_service import get_tv6_fixtures, get_tv6_prematch

router = APIRouter(tags=["TV6 Pre-match"])


@router.get("/fixtures", response_model=Tv6FixturesResponse)
def tv6_fixtures() -> Tv6FixturesResponse:
    return get_tv6_fixtures()


@router.get("/prematch", response_model=Tv6PrematchResponse)
def tv6_prematch(
    match_id: str | None = Query(None, max_length=64),
    home: str | None = Query(None, max_length=64),
    away: str | None = Query(None, max_length=64),
) -> Tv6PrematchResponse:
    return get_tv6_prematch(match_id=match_id, home=home, away=away)
