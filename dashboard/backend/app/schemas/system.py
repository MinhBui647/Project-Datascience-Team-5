"""Pydantic schemas for the 6-module Training_ML_Hethong system endpoints."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class TopScoreItem(BaseModel):
    score: str
    probability_pct: float


class KeyFactorItem(BaseModel):
    label: str
    impact_pct: float | None = None
    favor_team: str | None = None
    text: str


class SystemPredictionRow(BaseModel):
    match_id: str
    season: str
    date: str
    kickoff_time: str | None = None
    home_team: str
    away_team: str
    conclusion: str
    conclusion_level: str | None = None
    confidence: float
    p_home: float
    p_draw: float
    p_away: float
    pred_result: str
    pred_home_goals: int
    pred_away_goals: int
    likeliest_score: str
    top_scores: list[TopScoreItem] = Field(default_factory=list)
    exp_home_goals: float
    exp_away_goals: float
    hist_fav_win_rate: float | None = None
    hist_fav_not_lose_rate: float | None = None
    hist_n: int = 0
    key_factors: list[KeyFactorItem] = Field(default_factory=list)
    model_variant: str
    data_quality_flag: str
    flag_detail: str | None = None
    is_overdue: bool = False


class SystemPairPredictionRow(BaseModel):
    scheduled_match_id: str | None = None
    home_club_id: str
    away_club_id: str
    home_team: str
    away_team: str
    conclusion: str
    conclusion_level: str | None = None
    confidence: float
    p_home: float
    p_draw: float
    p_away: float
    pred_result: str
    pred_home_goals: int
    pred_away_goals: int
    likeliest_score: str
    top_scores: list[TopScoreItem] = Field(default_factory=list)
    exp_home_goals: float
    exp_away_goals: float
    hist_fav_win_rate: float | None = None
    hist_fav_not_lose_rate: float | None = None
    hist_n: int = 0
    key_factors: list[KeyFactorItem] = Field(default_factory=list)
    model_variant: str
    data_quality_flag: str
    flag_detail: str | None = None
    home_elo: float | None = None
    away_elo: float | None = None
    home_position: int | None = None
    away_position: int | None = None
    home_form: str | None = None
    away_form: str | None = None
    h2h_matches: int = 0
    h2h_home_points: float | None = None
    data_as_of: str | None = None
    reference_date: str | None = None


class SystemPredictionsResponse(BaseModel):
    available: bool
    readiness_verdict: str | None = None
    generated_at: str | None = None
    data_as_of: str | None = None
    features_sha256: str | None = None
    teams: list[str] = Field(default_factory=list)
    upcoming: list[SystemPredictionRow] = Field(default_factory=list)
    pair: SystemPairPredictionRow | None = None


class LineupPlayerItem(BaseModel):
    element: int
    name: str
    position: str
    p_start: float
    rank_in_club: int
    status: str
    availability: str
    start_rate5: float | None = None
    days_since_played: float | None = None


class FormationOvrItem(BaseModel):
    formation: str
    ovr: float


class TacticsRecommendationItem(BaseModel):
    club_id: str
    team: str
    opponent: str
    home: bool
    elo_gap: float | None = None
    opponent_class: str
    recommended_stance: str
    stance_basis: str
    usual_formation: str
    recommended_formation: str
    formation_changed: bool
    change_reason: str
    team_ovr_full_squad: float | None = None
    team_ovr_usual_now: float | None = None
    team_ovr_recommended: float | None = None
    absent: list[str] = Field(default_factory=list)
    replaced: list[str] = Field(default_factory=list)
    replacements: list[str] = Field(default_factory=list)
    recommended_xi: list[str] = Field(default_factory=list)
    ovr_by_formation: list[FormationOvrItem] = Field(default_factory=list)
    explanations: list[str] = Field(default_factory=list)
    match_id: str | None = None
    date: str | None = None


class ClubMatchPrep(BaseModel):
    club_id: str
    team: str
    match_id: str | None = None
    date: str | None = None
    opponent: str | None = None
    starting_xi: list[LineupPlayerItem] = Field(default_factory=list)
    bench: list[LineupPlayerItem] = Field(default_factory=list)
    absent_players: list[LineupPlayerItem] = Field(default_factory=list)
    tactics: TacticsRecommendationItem | None = None


class SystemMatchPrepResponse(BaseModel):
    available: bool
    readiness_verdict: str | None = None
    generated_at: str | None = None
    home: ClubMatchPrep | None = None
    away: ClubMatchPrep | None = None


class SeasonSimRow(BaseModel):
    team: str
    club_id: str
    played: int
    points: int
    goal_diff: int
    remaining_matches: int
    exp_points: float
    points_p10: float
    points_p90: float
    exp_rank: float
    most_likely_rank: int
    p_most_likely_rank: float
    p_title: float
    p_top4: float
    p_relegation: float
    fixtures_fallback_model: int = 0


class RankProbCell(BaseModel):
    team: str
    club_id: str
    rank: int
    probability: float


class SystemSeasonSimResponse(BaseModel):
    available: bool
    readiness_verdict: str | None = None
    generated_at: str | None = None
    data_as_of: str | None = None
    n_sims: int = 0
    sigma: float | None = None
    rows: list[SeasonSimRow] = Field(default_factory=list)
    rank_probs: list[RankProbCell] = Field(default_factory=list)


class StrengthRow(BaseModel):
    season: str
    team: str
    played: int
    points: int
    goal_diff: int
    table_rank: int
    pred_rest_ppg: float | None = None
    true_strength_rank: int
    rank_gap: int
    projected_points: float | None = None
    projected_rank: int
    verdict: str
    model_variant: str
    missing_inputs: list[str] = Field(default_factory=list)
    elo: float | None = None
    fm_xgd_pg: float | None = None
    sot_diff_pg: float | None = None
    bc_diff_pg: float | None = None
    gd_pg: float | None = None
    ppg: float | None = None


class ScheduleOpponentItem(BaseModel):
    opponent: str
    venue: Literal["home", "away", "unknown"]


class ScheduleRow(BaseModel):
    team: str
    n_matches: int
    n_home: int
    difficulty: float | None = None
    own_elo: float | None = None
    first_date: str
    last_date: str
    opponents: list[ScheduleOpponentItem] = Field(default_factory=list)
    hardest_opponent: str
    difficulty_rank: int
    expected_points: float | None = None
    complete_window: bool
    verdict: str


class StyleMetricItem(BaseModel):
    key: str
    label: str
    z_score: float
    rank: int


class StyleProfileRow(BaseModel):
    """Club style profile; intentionally omits axis2 and axis3 (unstable across splits)."""

    season: str
    team: str
    n_matches: int
    axis1: float | None = None
    usable_axes: list[int] = Field(default_factory=list)
    similar_1: str | None = None
    similar_2: str | None = None
    similar_distance: float | None = None
    profile: str
    metrics: list[StyleMetricItem] = Field(default_factory=list)


class SystemClubIntelResponse(BaseModel):
    available: bool
    readiness_verdict: str | None = None
    generated_at: str | None = None
    strength_condition: str | None = None
    style_condition: str | None = None
    strength_rows: list[StrengthRow] = Field(default_factory=list)
    schedule_rows: list[ScheduleRow] = Field(default_factory=list)
    style_rows: list[StyleProfileRow] = Field(default_factory=list)


class TrackRecordItem(BaseModel):
    what: str
    n: int
    value: float | None = None
    publish: bool
    note: str


class CalibrationBinItem(BaseModel):
    outcome: str
    bin: str
    n: int
    mean_prob: float | None = None
    observed: float | None = None


class SystemTrackRecordResponse(BaseModel):
    available: bool
    readiness_verdict: str | None = None
    generated_at: str | None = None
    resolved: int = 0
    min_resolved: int = 30
    publish: bool = False
    rows: list[TrackRecordItem] = Field(default_factory=list)
    calibration: list[CalibrationBinItem] = Field(default_factory=list)
    eval_summary: dict[str, Any] = Field(default_factory=dict)
