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
    first_season: str = "2000/01"
    latest_season: str
    latest_match_date: str
    total_matches: int
    latest_season_matches: int = 0
    total_seasons: int
    total_clubs: int
    n_test_matches: int = 0
    test_seasons: list[str]
    clubs: list[ClubInfo]
    season_teams: dict[str, list[str]]
    qa_passed: int
    qa_checks: int
    qa_warnings: int
    model_name: str
    data_mtime: str = ""
    loaded_at: str = ""
    data_version: str = ""
    last_sync_at: str = ""
    sync_source: str = ""


class DataVersionResponse(BaseModel):
    data_version: str
    latest_season: str
    latest_match_date: str
    total_matches: int
    latest_season_matches: int
    n_test_matches: int
    data_mtime: str
    loaded_at: str
    is_syncing: bool = False
    last_sync_at: str = ""
    sync_source: str = ""


class DataRefreshResponse(BaseModel):
    status: str
    synced_from_hf: bool = False
    latest_season: str
    latest_match_date: str
    total_matches: int
    latest_season_matches: int
    n_test_matches: int
    data_mtime: str
    loaded_at: str
    data_version: str = ""
    last_sync_at: str = ""
    sync_source: str = ""
    message: str


class PredictRequest(BaseModel):
    home_team: str = Field(..., min_length=1, max_length=100)
    away_team: str = Field(..., min_length=1, max_length=100)
    season: str | None = Field(None, max_length=16)
    match_id: str | None = Field(None, max_length=128)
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
    end_elo: float | None = None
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


class GoalComponentMetricRow(BaseModel):
    key: str
    label: str
    actual_mean: float
    pred_mean: float
    actual_std: float
    actual_var: float
    mae: float
    rmse: float


class ExactScoreMethodRow(BaseModel):
    key: str
    label: str
    mechanism: str
    hits: int
    n: int
    accuracy: float


class ScoreDistributionCompareItem(BaseModel):
    score: str
    actual_count: int
    actual_pct: float
    pred_count: int
    pred_pct: float


class ScoreEvaluationSummary(BaseModel):
    n_valid: int
    mode_score: str
    mode_actual_count: int
    mode_actual_pct: float
    mode_pred_count: int
    mode_pred_pct: float
    away_vs_home_var_diff_pct: float
    poisson_log_likelihood: float
    brier_over_2_5: float
    actual_over_2_5_rate: float
    goal_components: list[GoalComponentMetricRow]
    exact_score_methods: list[ExactScoreMethodRow]
    top_score_distribution: list[ScoreDistributionCompareItem]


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
    score_evaluation: ScoreEvaluationSummary | None = None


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
    # Head-to-head record from the source club's point of view (notable_pairs.csv)
    wins_source: int = 0
    wins_target: int = 0
    draws: int = 0
    points_share_source: float | None = None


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


class NotableSeasonRow(BaseModel):
    """A club-season where PageRank and the points table tell different stories."""

    season: str
    team: str
    club_id: str
    pts: int
    rank_points: int
    rank_pagerank: int
    rank_gap: int
    kind: str  # "champion_not_top" | "pagerank_higher" | "pagerank_lower"


class SeasonStoryRow(BaseModel):
    """One season of the network story: data coverage, who led the network, who won."""

    season: str
    matches: int
    clubs: int
    max_played: int
    status: str  # "full" | "partial_source" | "in_progress"
    spearman: float | None = None
    pr_top_team: str
    pr_top_club_id: str
    leader_team: str
    leader_club_id: str
    leader_pr_rank: int


class RivalryRow(BaseModel):
    """Head-to-head record oriented so that team_a is the side with more points."""

    team_a: str
    club_id_a: str
    team_b: str
    club_id_b: str
    meetings: int
    wins_a: int
    wins_b: int
    draws: int
    points_share_a: float


class LinkEvalRow(BaseModel):
    model: str
    config: str
    label: str
    kind: str
    log_loss: float
    delta: float
    lo: float | None = None
    hi: float | None = None
    base_log_loss: float | None = None


class NetworkCommunity(BaseModel):
    id: int
    size: int
    label: str
    median_first_season: str
    median_last_season: str
    median_seasons: float
    members: list[str]


class NetworkGraphResponse(BaseModel):
    summary: dict[str, Any]
    available_seasons: list[str]
    selected_season: str
    min_meetings: int
    nodes: list[NetworkNode]
    edges: list[NetworkEdge]
    season_comparison: list[SeasonPageRankRow]
    link_evaluation: list[LinkEvalRow]
    communities: list[NetworkCommunity] = []
    link_eval_n_matches: int | None = None
    notable_seasons: list[NotableSeasonRow] = []
    full_seasons: int = 0
    champions_top_pagerank: int = 0
    lopsided_pairs: list[RivalryRow] = []
    balanced_pairs: list[RivalryRow] = []
    season_story: list[SeasonStoryRow] = []


class GraphEloCorrelation(BaseModel):
    feature: str
    label: str
    r: float
    n: int


class GraphEloPoint(BaseModel):
    elo_diff: float
    pagerank_log_ratio: float


class ClubStrengthPoint(BaseModel):
    date: str
    season: str
    opponent: str
    venue: str
    elo: float | None = None
    pagerank: float | None = None


class GraphEloOverlapResponse(BaseModel):
    n_matches: int
    # Rows in master_features.csv and how many of them have no pre-match PageRank
    # (opening round of 2000/01, first match of a promoted club with no recent history)
    n_total: int = 0
    n_missing_pagerank: int = 0
    correlations: list[GraphEloCorrelation]
    scatter: list[GraphEloPoint]
    team: str
    available_teams: list[str]
    trajectory: list[ClubStrengthPoint]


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


class TacticalSideMetrics(BaseModel):
    team_name: str
    short_code: str
    dominance_score_100: float
    dominance_pct: float
    second_half_score_100: float
    second_half_net_goals: float
    second_half_goal_share_pct: float
    resilience_score_100: float
    lead_hold_pct: float
    comeback_pct: float
    chance_quality_score_100: float
    xg_per_shot: float | None = None
    finishing_score_100: float
    finishing_conv_pct: float
    finishing_over_xg: float | None = None
    h2h_edge_score_100: float
    venue_score_100: float
    venue_raw: float
    badges: list[str]


class TacticalMatchupResponse(BaseModel):
    season: str
    prediction_mode: str
    snapshot_date: str | None = None
    home: TacticalSideMetrics
    away: TacticalSideMetrics
    h2h_avg_total_goals: float
    h2h_over25_pct: float
    h2h_goal_tempo_score_100: float
    match_badges: list[str]
    auto_insights: list[str]


class ClubTacticalPoint(BaseModel):
    club_id: str
    team_name: str
    short_code: str
    logo_slug: str | None = None
    rank: int
    zone: str
    dominance_score_100: float
    dominance_pct: float
    finishing_score_100: float
    finishing_conv_pct: float
    chance_quality_score_100: float
    second_half_score_100: float
    resilience_score_100: float
    xg_per_shot: float | None = None
    badges: list[str]


class LeagueTacticalMapResponse(BaseModel):
    season: str
    as_of_date: str | None = None
    clubs: list[ClubTacticalPoint]


class SlicedEvalRow(BaseModel):
    group: str
    label: str
    n: int
    log_loss: float
    rps: float
    accuracy: float
    note: str


class UncertaintyRow(BaseModel):
    mode: str
    target_coverage: int
    tau: float | None = None
    actual_coverage_pct: float
    n_predicted: int
    n_abstained: int
    accuracy: float
    acc_ci_low: float | None = None
    acc_ci_high: float | None = None
    log_loss: float
    ll_ci_low: float | None = None
    ll_ci_high: float | None = None
    rps: float


class DrawTuningRow(BaseModel):
    w_draw: float
    n_draw_pred: int
    accuracy: float
    macro_f1: float
    draw_precision: float
    draw_recall: float
    draw_f1: float


class PostProcessingRow(BaseModel):
    protocol: str
    dataset: str
    config: str
    log_loss: float
    accuracy: float
    macro_f1: float
    draw_recall: float
    draw_precision: float
    n_draw_pred: int
    verdict: str


class SignificanceTestRow(BaseModel):
    test_name: str
    comparison: str
    metric: str
    base_score: float
    new_score: float
    delta: float
    ci_low: float
    ci_high: float
    p_value: float
    significant: bool
    conclusion: str


class TemporalDriftPoint(BaseModel):
    match_index: int
    date: str
    season: str
    rolling_ll: float
    rolling_acc: float


class SeasonBoundary(BaseModel):
    season: str
    start_index: int
    end_index: int
    n_matches: int


class DeepEvaluationResponse(BaseModel):
    val_season: str
    holdout_seasons: list[str]
    n_val: int
    n_holdout: int
    n_total: int
    best_w_draw: float
    opt_temperature: float
    sliced_by_phase: list[SlicedEvalRow]
    sliced_by_tier: list[SlicedEvalRow]
    uncertainty_oos: list[UncertaintyRow]
    uncertainty_insample: list[UncertaintyRow]
    draw_tuning: list[DrawTuningRow]
    post_processing: list[PostProcessingRow]
    significance_tests: list[SignificanceTestRow]
    temporal_drift: list[TemporalDriftPoint]
    season_boundaries: list[SeasonBoundary]
