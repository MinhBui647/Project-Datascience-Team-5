"""EDA routes separated so contracts can be checked without loading predictors."""
from __future__ import annotations

from typing import Literal
from fastapi import APIRouter, Depends, Query

from ..core.store import DataStore, get_store
from ..schemas.eda import EdaDiagnosticsResponse, EdaExplorerResponse, EdaFeaturesResponse
from ..services.eda_service import get_eda_diagnostics, get_eda_explorer, get_eda_features

router = APIRouter()


@router.get("/eda/explorer", response_model=EdaExplorerResponse)
def eda_explorer(
    season: str | None = Query(None, max_length=16),
    team: str | None = Query(None, max_length=100),
    venue: Literal["all", "home", "away"] = Query("all"),
    snapshot_date: str | None = Query(None, max_length=10),
    store: DataStore = Depends(get_store),
) -> EdaExplorerResponse:
    return get_eda_explorer(store, season, team, venue, snapshot_date)


@router.get("/eda/diagnostics", response_model=EdaDiagnosticsResponse)
def eda_diagnostics(
    season: str | None = Query(None, max_length=16),
    snapshot_date: str | None = Query(None, max_length=10),
    store: DataStore = Depends(get_store),
) -> EdaDiagnosticsResponse:
    return get_eda_diagnostics(store, season, snapshot_date)


@router.get("/eda/features", response_model=EdaFeaturesResponse)
def eda_features(
    season: str | None = Query(None, max_length=16),
    snapshot_date: str | None = Query(None, max_length=10),
    store: DataStore = Depends(get_store),
) -> EdaFeaturesResponse:
    return get_eda_features(store, season, snapshot_date)
