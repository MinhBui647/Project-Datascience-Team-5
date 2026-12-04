"""Pydantic schemas for Readiness Gate endpoints."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class ReadinessFileHashItem(BaseModel):
    file: str
    rows: int
    sha256: str | None = None
    latest_generated_at: str | None = None
    matches_report: bool
    is_history: bool


class ReadinessModuleItem(BaseModel):
    key: str
    name: str
    question: str
    status: str
    reasons: list[str] = Field(default_factory=list)
    features: list[str] = Field(default_factory=list)
    recommended: list[str] = Field(default_factory=list)
    waiting_on: list[str] = Field(default_factory=list)
    issue_codes: list[str] = Field(default_factory=list)
    target_tab: Literal["predict", "overview", "lab"]


class ReadinessSummaryResponse(BaseModel):
    available: bool
    verdict: str
    created_at: str | None = None
    hf_revision: str | None = None
    data_schema_version: int | None = None
    n_matches: int = 0
    latest_played_match: str | None = None
    features_sha256: str | None = None
    hash_consistent: bool = False
    checked_files_count: int = 0
    matched_files_count: int = 0
    file_hashes: list[ReadinessFileHashItem] = Field(default_factory=list)
    splits: dict[str, str] = Field(default_factory=dict)
    modules: list[ReadinessModuleItem] = Field(default_factory=list)
    counts_by_status: dict[str, int] = Field(default_factory=dict)
    counts_by_severity: dict[str, int] = Field(default_factory=dict)
    counts_by_owner: dict[str, int] = Field(default_factory=dict)
    note: str | None = None


class ReadinessIssueItem(BaseModel):
    code: str
    severity: str
    owner: str
    notify: list[str] = Field(default_factory=list)
    title: str
    modules: list[str] = Field(default_factory=list)
    detail: str
    evidence: str
    action: str
    done_when: str


class ReadinessIssuesResponse(BaseModel):
    available: bool
    total: int = 0
    owners: list[str] = Field(default_factory=list)
    severities: list[str] = Field(default_factory=list)
    modules: list[str] = Field(default_factory=list)
    items: list[ReadinessIssueItem] = Field(default_factory=list)


class InfluenceTestItem(BaseModel):
    test_id: str
    name: str
    features: str
    n_matches: int
    eval_seasons: str
    delta_hda: float | None = None
    ci_low_hda: float | None = None
    ci_high_hda: float | None = None
    p_holm_hda: float | None = None
    outcome_hda: str
    delta_goals: float | None = None
    ci_low_goals: float | None = None
    ci_high_goals: float | None = None
    p_holm_goals: float | None = None
    outcome_goals: str


class StrengthTestItem(BaseModel):
    test_id: str
    name: str
    features: str
    n_rows: int
    eval_seasons: str
    r2_base: float | None = None
    r2_new: float | None = None
    delta_mse: float | None = None
    ci_low: float | None = None
    ci_high: float | None = None
    outcome: str


class StyleLoadingItem(BaseModel):
    feature: str
    weight: float


class StyleAxisItem(BaseModel):
    axis: int
    explained: float
    stability: float | None = None
    usable: bool
    top_loadings: list[StyleLoadingItem] = Field(default_factory=list)


class PsiDriftItem(BaseModel):
    feature: str
    group: str
    status: str
    psi_train_dev: float | None = None
    psi_train_current: float | None = None
    condition: str


class TrackGateInfo(BaseModel):
    predictions: int = 0
    resolved: int = 0
    min_resolved: int = 30
    publish: bool = False


class ReadinessEvidenceResponse(BaseModel):
    available: bool
    influence_tests: list[InfluenceTestItem] = Field(default_factory=list)
    strength_tests: list[StrengthTestItem] = Field(default_factory=list)
    style_axes: list[StyleAxisItem] = Field(default_factory=list)
    style_threshold: float = 0.7
    psi_drift: list[PsiDriftItem] = Field(default_factory=list)
    track_gate: TrackGateInfo = Field(default_factory=TrackGateInfo)
    feature_status_counts: dict[str, int] = Field(default_factory=dict)
