"""API v1 routes for Readiness Gate."""
from __future__ import annotations

from fastapi import APIRouter, Query

from ..schemas.readiness import (
    ReadinessEvidenceResponse,
    ReadinessIssuesResponse,
    ReadinessSummaryResponse,
)
from ..services.readiness_service import (
    get_readiness_evidence,
    get_readiness_issues,
    get_readiness_summary,
)

router = APIRouter(tags=["Readiness"])


@router.get("/readiness/summary", response_model=ReadinessSummaryResponse)
def readiness_summary() -> ReadinessSummaryResponse:
    return get_readiness_summary()


@router.get("/readiness/issues", response_model=ReadinessIssuesResponse)
def readiness_issues(
    severity: str | None = Query(None, max_length=32),
    owner: str | None = Query(None, max_length=100),
    module: str | None = Query(None, max_length=64),
) -> ReadinessIssuesResponse:
    return get_readiness_issues(severity=severity, owner=owner, module=module)


@router.get("/readiness/evidence", response_model=ReadinessEvidenceResponse)
def readiness_evidence() -> ReadinessEvidenceResponse:
    return get_readiness_evidence()
