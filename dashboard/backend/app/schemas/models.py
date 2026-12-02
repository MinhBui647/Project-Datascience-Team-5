"""Pydantic v2 schemas for KHDL Team 5 EPL Forecast Lab API."""
from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class ClubInfo(BaseModel):
    club_id: str
    team_name: str
    short_code: str
    logo_slug: str | None = None
    in_latest_season: bool = False


class MetaResponse(BaseModel):
    project_name: str
    seasons: list[str]
    latest_season: str
    latest_match_date: str
    total_matches: int
    total_seasons: int
    total_clubs: int
    test_seasons: list[str]
    clubs: list[ClubInfo]
    season_teams: dict[str, list[str]]
    qa_passed: int
    qa_checks: int
    qa_warnings: int
    model_name: str


class PredictRequest(BaseModel):
    home_team: str = Field(..., min_length=1)
    away_team: str = Field(..., min_length=1)
    season: str | None = None
    match_id: str | None = None
    elo_delta_home: float = Field(0.0, ge=-300.0, le=300.0)
    elo_delta_away: float = Field(0.0, ge=-300.0, le=300.0)
    xg_delta_home: float = Field(0.0, ge=-1.5, le=1.5)
    xg_delta_away: float = Field(0.0, ge=-1.5, le=1.5)
    goals_delta_home: float = Field(0.0, ge=-2.0, le=2.0)
    goals_delta_away: float = Field(0.0, ge=-2.0, le=2.0)


class ModelProbRow(BaseModel):
    model: str
    label: str
    p_home: float
    p_draw: float
    p_away: float
    predicted_result: str


class ScorelineProb(BaseModel):
    score: str
    home_goals: int
    away_goals: int
    probability: float


class FeatureComparisonItem(BaseModel):
    key: str
    label: str
    home_value: float | None
    away_value: float | None
    diff: float | None
    unit: str = ""
    higher_is_better: bool = True


class H2HMatchItem(BaseModel):
    date: str
    season: str
    home_team: str
    away_team: str
    home_goals: int
    away_goals: int
    result: str


class H2HTimelinePoint(BaseModel):
    date: str
    season: str
    home_team: str
    away_team: str
    home_goals: int
    away_goals: int
    gd_home: int


class H2HSummary(BaseModel):
    total_meetings: int
    home_team_wins: int
    draws: int
    away_team_wins: int
    points_share_home: float | None = None
    lopsidedness: float | None = None
    recent_matches: list[H2HMatchItem]
    timeline: list[H2HTimelinePoint] = []


class ActualMatchResult(BaseModel):
    match_id: str
    date: str
    season: str
    home_goals: int
    away_goals: int
    result: str
    score: str


class PredictResponse(BaseModel):
    home_club: ClubInfo
    away_club: ClubInfo
    season: str
    prediction_mode: str = "season_latest"
    snapshot_date: str | None = None
    what_if_active: bool
    lam_home: float
    lam_away: float
    rho: float
    models: list[ModelProbRow]
    primary_probs: ModelProbRow
    score_matrix_7x7: list[list[float]]
    top_scores: list[ScorelineProb]
    derived_markets: dict[str, float]
    feature_comparison: list[FeatureComparisonItem]
    h2h: H2HSummary
    actual_match: ActualMatchResult | None = None


class StandingsRow(BaseModel):
    rank: int
    club_id: str
    team_name: str
    short_code: str
    logo_slug: str | None = None
    played: int
    won: int
    drawn: int
    lost: int
    gf: int
    ga: int
    gd: int
    pts: int
    ppg: float
    elo: float | None = None
    xg5: float | None = None
    form5: list[str]
    zone: str


class TrajectoryPoint(BaseModel):
    match_number: int
    date: str
    cum_pts: int
    cum_gd: int
    elo: float | None = None
    xg5: float | None = None
    round_rank: int


class ClubTrajectory(BaseModel):
    club_id: str
    team_name: str
    short_code: str
    final_rank: int
    final_pts: int
    points: list[TrajectoryPoint]


class SeasonKpi(BaseModel):
    season: str
    matches_played: int
    avg_goals_per_match: float
    home_win_pct: float
    draw_pct: float
    away_win_pct: float
    leader_team: str
    leader_pts: int


class LeagueOverviewResponse(BaseModel):
    season: str
    kpis: SeasonKpi
    standings: list[StandingsRow]
    trajectories: list[ClubTrajectory]


class SeasonEdaRow(BaseModel):
    season: str
    n_matches: int
    home_win_pct: float
    draw_pct: float
    away_win_pct: float
    avg_home_goals: float
    avg_away_goals: float
    avg_total_goals: float
    home_adv_pct: float


class EdaResponse(BaseModel):
    total_matches: int
    total_seasons: int
    overall_home_pct: float
    overall_draw_pct: float
    overall_away_pct: float
    overall_avg_goals: float
    seasons: list[SeasonEdaRow]


class ClubMatchLogRow(BaseModel):
    match_id: str
    date: str
    venue: str
    opponent: str
    opponent_id: str
    goals_for: int
    goals_against: int
    result: str
    elo_pre: float | None = None
    xg5: float | None = None


class ClubSeasonElo(BaseModel):
    season: str
    end_elo: float
    final_pts: int
    played: int


class ClubVenueSeasonRow(BaseModel):
    season: str
    home_played: int
    home_win_pct: float | None = None
    away_played: int
    away_win_pct: float | None = None


class ClubVenueSummaryRow(BaseModel):
    venue: str
    played: int
    win_pct: float
    draw_pct: float
    loss_pct: float
    avg_gf: float
    avg_ga: float


class ClubSeasonCurvePoint(BaseModel):
    match_number: int
    cum_pts: int


class ClubSeasonCurve(BaseModel):
    season: str
    points: list[ClubSeasonCurvePoint]


class ClubDetailResponse(BaseModel):
    club: ClubInfo
    season: str
    played: int
    won: int
    drawn: int
    lost: int
    pts: int
    ppg: float
    latest_elo: float | None = None
    match_log: list[ClubMatchLogRow]
    elo_history: list[ClubSeasonElo]
    venue_by_season: list[ClubVenueSeasonRow] = []
    venue_summary: list[ClubVenueSummaryRow] = []
    season_curves: list[ClubSeasonCurve] = []


class ClubTimeSeriesPoint(BaseModel):
    date: str
    season: str
    value: float


class ClubCompareSeries(BaseModel):
    team_name: str
    short_code: str
    form5: list[ClubTimeSeriesPoint]
    elo: list[ClubTimeSeriesPoint]


class ClubCompareResponse(BaseModel):
    season_from: str
    season_to: str
    teams: list[ClubCompareSeries]


class TestMetricRow(BaseModel):
    model: str
    n: int
    log_loss: float
    rps: float
    brier: float
    accuracy: float


class HypothesisRow(BaseModel):
    H: str
    hypothesis: str
    n_matches: int
    eval_seasons: str
    ll_base: float | None = None
    ll_new: float | None = None
    delta: float
    ci_low: float
    ci_high: float
    verdict: str
    source: str


class ClassMetricRow(BaseModel):
    label: str
    name: str
    precision: float
    recall: float
    f1: float
    support: int


class ReliabilityBin(BaseModel):
    bin_center: float
    mean_pred: float
    observed_freq: float
    count: int


class ReliabilitySeries(BaseModel):
    label: str
    ece: float
    bins: list[ReliabilityBin]


class SeasonBreakdownRow(BaseModel):
    season: str
    n: int
    log_loss: float
    accuracy: float
    home_goal_mae: float
    away_goal_mae: float


class RollingAccuracyPoint(BaseModel):
    date: str
    season: str
    match_index: int
    rolling_acc: float


class GoalAverageComparison(BaseModel):
    actual_home_avg: float
    pred_home_avg: float
    actual_away_avg: float
    pred_away_avg: float


class EvaluationSummaryResponse(BaseModel):
    n_test: int
    final_model: str
    macro_f1: float
    accuracy: float
    home_goal_mae: float
    away_goal_mae: float
    home_goal_rmse: float
    away_goal_rmse: float
    exact_score_rate: float
    consistent_exact_score_rate: float
    test_metrics: list[TestMetricRow]
    hypotheses: list[HypothesisRow]
    class_metrics: list[ClassMetricRow]
    confusion_matrix: list[list[int]]
    confusion_labels: list[str]
    reliability: list[ReliabilitySeries]
    season_breakdown: list[SeasonBreakdownRow]
    rolling_accuracy: list[RollingAccuracyPoint] = []
    goal_averages: GoalAverageComparison | None = None


class PredictionRow(BaseModel):
    match_id: str
    season: str
    date: str
    home_team: str
    away_team: str
    home_id: str
    away_id: str
    p_home: float
    p_draw: float
    p_away: float
    pred_result: str
    true_result: str
    exp_home_goals: float
    exp_away_goals: float
    likeliest_score: str
    pred_score_consistent: str
    true_score: str
    log_loss: float
    correct: bool
    upset: bool


class PredictionsPageResponse(BaseModel):
    total: int
    items: list[PredictionRow]


class NetworkNode(BaseModel):
    club_id: str
    team: str
    short_code: str
    logo_slug: str | None = None
    community: int
    pagerank_alltime: float
    degree_opponents: int
    strength_matches: int
    seasons_in_league: int
    first_season: str
    last_season: str
    mean_season_pagerank: float


class NetworkEdge(BaseModel):
    source: str
    target: str
    source_name: str
    target_name: str
    meetings: int


class SeasonPageRankRow(BaseModel):
    team: str
    club_id: str
    season: str
    played: int
    pts: int
    gd: int
    pagerank: float
    rank_points: int
    rank_pagerank: int
    rank_gap: int


class LinkEvalRow(BaseModel):
    model: str
    config: str
    label: str
    kind: str
    log_loss: float
    delta: float
    lo: float
    hi: float


class NetworkGraphResponse(BaseModel):
    summary: dict[str, Any]
    available_seasons: list[str]
    selected_season: str
    min_meetings: int
    nodes: list[NetworkNode]
    edges: list[NetworkEdge]
    season_comparison: list[SeasonPageRankRow]
    link_evaluation: list[LinkEvalRow]


class QaCheckItem(BaseModel):
    name: str
    passed: bool
    detail: str


class QaReportResponse(BaseModel):
    checks: int
    passed: int
    failed: list[Any]
    warnings: list[str]
    run_info: dict[str, Any]
    items: list[QaCheckItem]
