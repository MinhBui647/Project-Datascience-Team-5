"""Typed read-only EDA contracts; all nullable metrics serialize as JSON null."""
from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class EdaSeasonTrend(BaseModel):
    season: str
    n_matches: int
    expected_matches: int
    complete: bool
    home_win_pct: float
    draw_pct: float
    away_win_pct: float
    avg_home_goals: float
    avg_away_goals: float
    avg_total_goals: float
    home_adv_pct: float


class EdaScoreCell(BaseModel):
    home_goals: int
    away_goals: int
    count: int
    pct: float


class EdaGoalBin(BaseModel):
    goals: int
    count: int
    pct: float


class EdaPossessionSeason(BaseModel):
    season: str
    venue: Literal["home", "away"]
    n_total: int
    n_valid: int
    possession: float | None
    xg: float | None
    n_paired: int


class EdaPossessionPoint(BaseModel):
    team: str
    season: str
    possession: float
    xg: float
    n: int


class EdaClubSummary(BaseModel):
    team: str
    n_matches: int
    n_possession: int
    n_paired: int
    possession: float | None
    xg: float | None
    goals_for: float | None
    win_pct: float | None
    possession_xg_rho: float | None


class EdaExplorerResponse(BaseModel):
    season: str
    team: str
    venue: Literal["all", "home", "away"]
    snapshot_date: str | None
    total_matches: int
    complete_seasons: int
    seasons: list[EdaSeasonTrend]
    score_cells: list[EdaScoreCell]
    goal_distribution: list[EdaGoalBin]
    possession_by_season: list[EdaPossessionSeason]
    possession_scatter: list[EdaPossessionPoint]
    club: EdaClubSummary
    notes: list[str]


class EdaCoverageCell(BaseModel):
    season: str
    metric: str
    n_valid: int
    n_total: int
    coverage_pct: float


class EdaSeasonCoverage(BaseModel):
    season: str
    n_matches: int
    expected_matches: int
    complete: bool


class EdaAnomalySample(BaseModel):
    match_id: str
    date: str
    home_team: str
    away_team: str
    detail: str
    evidence: list[str] = Field(default_factory=list)


class EdaAnomaly(BaseModel):
    key: str
    label: str
    count: int
    severity: Literal["warning", "info"]
    description: str
    samples: list[EdaAnomalySample]
    n_checked: int = 0
    rule: str = ""
    impact: str = ""
    handling: str = ""


class EdaDiagnosticsResponse(BaseModel):
    season: str
    snapshot_date: str | None
    n_matches: int
    seasons: list[EdaSeasonCoverage]
    metrics: list[str]
    coverage: list[EdaCoverageCell]
    anomalies: list[EdaAnomaly]
    possession_valid: int
    possession_excluded: int
    notes: list[str]


class EdaFeatureRow(BaseModel):
    feature: str
    label: str
    group: str
    n_valid: int
    coverage_pct: float
    rho_goal_diff: float | None
    rho_common: float | None


class EdaFeatureGroup(BaseModel):
    group: str
    n_features: int
    coverage_pct: float
    strongest_feature: str | None
    strongest_rho: float | None


class EdaCatalogueFeature(EdaFeatureRow):
    numeric: bool
    definition: str
    decision: str
    caution: str
    available: bool


class EdaCorrelationFeature(BaseModel):
    feature: str
    label: str


class EdaCorrelationCell(BaseModel):
    x: str
    y: str
    rho_available: float | None
    n_available: int
    rho_common: float | None
    n_common: int


class EdaEloOutcome(BaseModel):
    label: str
    n_matches: int
    home_win_pct: float | None
    draw_pct: float | None
    away_win_pct: float | None
    avg_goal_diff: float | None


class EdaConditionalComparison(BaseModel):
    feature: str
    label: str
    low_threshold: float
    high_threshold: float
    all_low_n: int
    all_high_n: int
    all_low_home_pct: float | None
    all_high_home_pct: float | None
    balanced_low_n: int
    balanced_high_n: int
    balanced_low_home_pct: float | None
    balanced_high_home_pct: float | None
    all_low_elo_mean: float | None
    all_high_elo_mean: float | None
    balanced_low_elo_mean: float | None
    balanced_high_elo_mean: float | None


class EdaFeaturesResponse(BaseModel):
    season: str
    snapshot_date: str | None
    n_matches: int
    common_n: int
    groups: list[EdaFeatureGroup]
    features: list[EdaFeatureRow]
    notes: list[str]
    total_candidates: int = 0
    excluded_candidates: int = 0
    catalogue: list[EdaCatalogueFeature] = Field(default_factory=list)
    catalogue_groups: list[EdaFeatureGroup] = Field(default_factory=list)
    correlation_features: list[EdaCorrelationFeature] = Field(default_factory=list)
    correlation_matrix: list[EdaCorrelationCell] = Field(default_factory=list)
    elo_outcomes: list[EdaEloOutcome] = Field(default_factory=list)
    conditional_comparisons: list[EdaConditionalComparison] = Field(default_factory=list)
