export interface ClubInfo {
  club_id: string;
  team_name: string;
  short_code: string;
  logo_slug: string | null;
  in_latest_season: boolean;
}

export interface MetaResponse {
  project_name: string;
  seasons: string[];
  first_season?: string;
  latest_season: string;
  latest_match_date: string;
  total_matches: number;
  latest_season_matches?: number;
  total_seasons: number;
  total_clubs: number;
  n_test_matches?: number;
  test_seasons: string[];
  clubs: ClubInfo[];
  season_teams: Record<string, string[]>;
  qa_passed: number;
  qa_checks: number;
  qa_warnings: number;
  model_name: string;
  data_mtime?: string;
  loaded_at?: string;
  data_version?: string;
  last_sync_at?: string;
  sync_source?: string;
}

export interface DataVersionResponse {
  data_version: string;
  latest_season: string;
  latest_match_date: string;
  total_matches: number;
  latest_season_matches: number;
  n_test_matches: number;
  data_mtime: string;
  loaded_at: string;
  is_syncing: boolean;
  last_sync_at?: string;
  sync_source?: string;
}

export interface DataRefreshResponse {
  status: string;
  synced_from_hf: boolean;
  latest_season: string;
  latest_match_date: string;
  total_matches: number;
  latest_season_matches: number;
  n_test_matches: number;
  data_mtime: string;
  loaded_at: string;
  data_version?: string;
  last_sync_at?: string;
  sync_source?: string;
  message: string;
}

export interface PredictRequest {
  home_team: string;
  away_team: string;
  season?: string;
  match_id?: string | null;
  elo_delta_home?: number;
  elo_delta_away?: number;
  xg_delta_home?: number;
  xg_delta_away?: number;
  goals_delta_home?: number;
  goals_delta_away?: number;
}

export interface ModelProbRow {
  model: string;
  label: string;
  p_home: number;
  p_draw: number;
  p_away: number;
  predicted_result: "H" | "D" | "A" | string;
}

export interface ScorelineProb {
  score: string;
  home_goals: number;
  away_goals: number;
  probability: number;
}

export interface FeatureComparisonItem {
  key: string;
  label: string;
  home_value: number | null;
  away_value: number | null;
  diff: number | null;
  unit: string;
  higher_is_better: boolean;
}

export interface H2HMatchItem {
  date: string;
  season: string;
  home_team: string;
  away_team: string;
  home_goals: number;
  away_goals: number;
  result: string;
}

export interface H2HTimelinePoint {
  date: string;
  season: string;
  home_team: string;
  away_team: string;
  home_goals: number;
  away_goals: number;
  gd_home: number;
}

export interface H2HSummary {
  total_meetings: number;
  home_team_wins: number;
  draws: number;
  away_team_wins: number;
  points_share_home?: number | null;
  lopsidedness?: number | null;
  recent_matches: H2HMatchItem[];
  timeline?: H2HTimelinePoint[];
}

export interface ActualMatchResult {
  match_id: string;
  date: string;
  season: string;
  home_goals: number;
  away_goals: number;
  result: string;
  score: string;
}

export interface PredictResponse {
  home_club: ClubInfo;
  away_club: ClubInfo;
  season: string;
  prediction_mode: "pre_match_replay" | "season_latest" | string;
  snapshot_date: string | null;
  what_if_active: boolean;
  lam_home: number;
  lam_away: number;
  rho: number;
  models: ModelProbRow[];
  primary_probs: ModelProbRow;
  score_matrix_7x7: number[][];
  top_scores: ScorelineProb[];
  derived_markets: {
    over_2_5: number;
    btts: number;
    home_clean_sheet: number;
    away_clean_sheet: number;
  };
  feature_comparison: FeatureComparisonItem[];
  h2h: H2HSummary;
  actual_match: ActualMatchResult | null;
}

export interface StandingsRow {
  rank: number;
  club_id: string;
  team_name: string;
  short_code: string;
  logo_slug: string | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  ppg: number;
  elo: number | null;
  xg5: number | null;
  form5: string[];
  zone: "ucl" | "uel" | "relegation" | "midtable" | string;
}

export interface TrajectoryPoint {
  match_number: number;
  date: string;
  cum_pts: number;
  cum_gd: number;
  elo: number | null;
  xg5: number | null;
  round_rank: number;
}

export interface ClubTrajectory {
  club_id: string;
  team_name: string;
  short_code: string;
  final_rank: number;
  final_pts: number;
  points: TrajectoryPoint[];
}

export interface SeasonKpi {
  season: string;
  matches_played: number;
  avg_goals_per_match: number;
  home_win_pct: number;
  draw_pct: number;
  away_win_pct: number;
  leader_team: string;
  leader_pts: number;
}

export interface LeagueOverviewResponse {
  season: string;
  kpis: SeasonKpi;
  standings: StandingsRow[];
  trajectories: ClubTrajectory[];
}

export interface SeasonEdaRow {
  season: string;
  n_matches: number;
  home_win_pct: number;
  draw_pct: number;
  away_win_pct: number;
  avg_home_goals: number;
  avg_away_goals: number;
  avg_total_goals: number;
  home_adv_pct: number;
}

export interface EdaResponse {
  total_matches: number;
  total_seasons: number;
  overall_home_pct: number;
  overall_draw_pct: number;
  overall_away_pct: number;
  overall_avg_goals: floatOrNumber;
  seasons: SeasonEdaRow[];
}
type floatOrNumber = number;

export interface ClubMatchLogRow {
  match_id: string;
  date: string;
  venue: "H" | "A" | string;
  opponent: string;
  opponent_id: string;
  goals_for: number;
  goals_against: number;
  result: "W" | "D" | "L" | string;
  elo_pre: number | null;
  xg5: number | null;
}

export interface ClubSeasonElo {
  season: string;
  end_elo: number | null;
  final_pts: number;
  played: number;
}

export interface ClubVenueSeasonRow {
  season: string;
  home_played: number;
  home_win_pct: number | null;
  away_played: number;
  away_win_pct: number | null;
}

export interface ClubVenueSummaryRow {
  venue: string;
  played: number;
  win_pct: number;
  draw_pct: number;
  loss_pct: number;
  avg_gf: number;
  avg_ga: number;
}

export interface ClubSeasonCurvePoint {
  match_number: number;
  cum_pts: number;
}

export interface ClubSeasonCurve {
  season: string;
  points: ClubSeasonCurvePoint[];
}

export interface ClubDetailResponse {
  club: ClubInfo;
  season: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pts: number;
  ppg: number;
  latest_elo: number | null;
  match_log: ClubMatchLogRow[];
  elo_history: ClubSeasonElo[];
  venue_by_season?: ClubVenueSeasonRow[];
  venue_summary?: ClubVenueSummaryRow[];
  season_curves?: ClubSeasonCurve[];
}

export interface ClubTimeSeriesPoint {
  date: string;
  season: string;
  value: number;
}

export interface ClubCompareSeries {
  team_name: string;
  short_code: string;
  form5: ClubTimeSeriesPoint[];
  elo: ClubTimeSeriesPoint[];
}

export interface ClubCompareResponse {
  season_from: string;
  season_to: string;
  teams: ClubCompareSeries[];
}

export interface TestMetricRow {
  model: string;
  n: number;
  log_loss: number;
  rps: number;
  brier: number;
  accuracy: number;
}

export interface HypothesisRow {
  H: string;
  hypothesis: string;
  n_matches: number;
  eval_seasons: string;
  ll_base: number | null;
  ll_new: number | null;
  delta: number;
  ci_low: number;
  ci_high: number;
  verdict: string;
  source: string;
}

export interface ClassMetricRow {
  label: string;
  name: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ReliabilityBin {
  bin_center: number;
  mean_pred: number;
  observed_freq: number;
  count: number;
}

export interface ReliabilitySeries {
  label: string;
  ece: number;
  bins: ReliabilityBin[];
}

export interface SeasonBreakdownRow {
  season: string;
  n: number;
  log_loss: number;
  accuracy: number;
  home_goal_mae: number;
  away_goal_mae: number;
}

export interface RollingAccuracyPoint {
  date: string;
  season: string;
  match_index: number;
  rolling_acc: number;
}

export interface GoalAverageComparison {
  actual_home_avg: number;
  pred_home_avg: number;
  actual_away_avg: number;
  pred_away_avg: number;
}

export interface GoalComponentMetricRow {
  key: string;
  label: string;
  actual_mean: number;
  pred_mean: number;
  actual_std: number;
  actual_var: number;
  mae: number;
  rmse: number;
}

export interface ExactScoreMethodRow {
  key: string;
  label: string;
  mechanism: string;
  hits: number;
  n: number;
  accuracy: number;
}

export interface ScoreDistributionCompareItem {
  score: string;
  actual_count: number;
  actual_pct: number;
  pred_count: number;
  pred_pct: number;
}

export interface ScoreEvaluationSummary {
  n_valid: number;
  mode_score: string;
  mode_actual_count: number;
  mode_actual_pct: number;
  mode_pred_count: number;
  mode_pred_pct: number;
  away_vs_home_var_diff_pct: number;
  poisson_log_likelihood: number;
  brier_over_2_5: number;
  actual_over_2_5_rate: number;
  goal_components: GoalComponentMetricRow[];
  exact_score_methods: ExactScoreMethodRow[];
  top_score_distribution: ScoreDistributionCompareItem[];
}

export interface EvaluationSummaryResponse {
  n_test: number;
  final_model: string;
  macro_f1: number;
  accuracy: number;
  home_goal_mae: number;
  away_goal_mae: number;
  home_goal_rmse: number;
  away_goal_rmse: number;
  exact_score_rate: number;
  consistent_exact_score_rate: number;
  test_metrics: TestMetricRow[];
  hypotheses: HypothesisRow[];
  class_metrics: ClassMetricRow[];
  confusion_matrix: number[][];
  confusion_labels: string[];
  reliability: ReliabilitySeries[];
  season_breakdown: SeasonBreakdownRow[];
  rolling_accuracy?: RollingAccuracyPoint[];
  goal_averages?: GoalAverageComparison | null;
  score_evaluation?: ScoreEvaluationSummary | null;
}

export interface PredictionRow {
  match_id: string;
  season: string;
  date: string;
  home_team: string;
  away_team: string;
  home_id: string;
  away_id: string;
  p_home: number;
  p_draw: number;
  p_away: number;
  pred_result: string;
  true_result: string;
  exp_home_goals: number;
  exp_away_goals: number;
  likeliest_score: string;
  pred_score_consistent: string;
  true_score: string;
  log_loss: number;
  correct: boolean;
  upset: boolean;
}

export interface PredictionsPageResponse {
  total: number;
  items: PredictionRow[];
}

export interface NetworkNode {
  club_id: string;
  team: string;
  short_code: string;
  logo_slug: string | null;
  community: number;
  pagerank_alltime: number;
  degree_opponents: number;
  strength_matches: number;
  seasons_in_league: number;
  first_season: string;
  last_season: string;
  mean_season_pagerank: number;
}

export interface NetworkEdge {
  source: string;
  target: string;
  source_name: string;
  target_name: string;
  meetings: number;
  /** Head-to-head record seen from `source` (notable_pairs.csv). */
  wins_source: number;
  wins_target: number;
  draws: number;
  points_share_source: number | null;
}

export interface SeasonPageRankRow {
  team: string;
  club_id: string;
  season: string;
  played: number;
  pts: number;
  gd: number;
  pagerank: number;
  rank_points: number;
  rank_pagerank: number;
  rank_gap: number;
}

export interface NotableSeasonRow {
  season: string;
  team: string;
  club_id: string;
  pts: number;
  rank_points: number;
  rank_pagerank: number;
  rank_gap: number;
  kind: "champion_not_top" | "pagerank_higher" | "pagerank_lower";
}

export interface SeasonStoryRow {
  season: string;
  matches: number;
  clubs: number;
  max_played: number;
  status: "full" | "partial_source" | "in_progress";
  spearman: number | null;
  pr_top_team: string;
  pr_top_club_id: string;
  leader_team: string;
  leader_club_id: string;
  leader_pr_rank: number;
}

export interface RivalryRow {
  team_a: string;
  club_id_a: string;
  team_b: string;
  club_id_b: string;
  meetings: number;
  wins_a: number;
  wins_b: number;
  draws: number;
  points_share_a: number;
}

export interface LinkEvalRow {
  model: string;
  config: string;
  label: string;
  kind: string;
  log_loss: number;
  delta: number;
  lo: number | null;
  hi: number | null;
  base_log_loss: number | null;
}

export interface NetworkCommunity {
  id: number;
  size: number;
  label: string;
  median_first_season: string;
  median_last_season: string;
  median_seasons: number;
  members: string[];
}

export interface NetworkGraphResponse {
  summary: {
    n_teams: number;
    n_matches: number;
    n_edges_undirected: number;
    density: number;
    modularity: number;
    spearman_mean: number;
    spearman_min: number;
    communities: Array<{
      id: number;
      size: number;
      mean_seasons: number;
      members: string[];
    }>;
  };
  available_seasons: string[];
  selected_season: string;
  min_meetings: number;
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  season_comparison: SeasonPageRankRow[];
  link_evaluation: LinkEvalRow[];
  communities: NetworkCommunity[];
  link_eval_n_matches: number | null;
  notable_seasons: NotableSeasonRow[];
  full_seasons: number;
  champions_top_pagerank: number;
  lopsided_pairs: RivalryRow[];
  balanced_pairs: RivalryRow[];
  season_story: SeasonStoryRow[];
}

export interface GraphEloCorrelation {
  feature: string;
  label: string;
  r: number;
  n: number;
}

export interface GraphEloPoint {
  elo_diff: number;
  pagerank_log_ratio: number;
}

export interface ClubStrengthPoint {
  date: string;
  season: string;
  opponent: string;
  venue: "H" | "A";
  elo: number | null;
  pagerank: number | null;
}

export interface GraphEloOverlapResponse {
  n_matches: number;
  n_total: number;
  n_missing_pagerank: number;
  correlations: GraphEloCorrelation[];
  scatter: GraphEloPoint[];
  team: string;
  available_teams: string[];
  trajectory: ClubStrengthPoint[];
}

export interface QaCheckItem {
  name: string;
  passed: boolean;
  detail: string;
}

export interface QaReportResponse {
  checks: number;
  passed: number;
  failed: unknown[];
  warnings: string[];
  run_info: Record<string, unknown>;
  items: QaCheckItem[];
}

export interface TacticalSideMetrics {
  team_name: string;
  short_code: string;
  dominance_score_100: number;
  dominance_pct: number;
  second_half_score_100: number;
  second_half_net_goals: number;
  second_half_goal_share_pct: number;
  resilience_score_100: number;
  lead_hold_pct: number;
  comeback_pct: number;
  chance_quality_score_100: number;
  xg_per_shot: number | null;
  finishing_score_100: number;
  finishing_conv_pct: number;
  finishing_over_xg: number | null;
  h2h_edge_score_100: number;
  venue_score_100: number;
  venue_raw: number;
  badges: string[];
}

export interface TacticalMatchupResponse {
  season: string;
  prediction_mode: string;
  snapshot_date: string | null;
  home: TacticalSideMetrics;
  away: TacticalSideMetrics;
  h2h_avg_total_goals: number;
  h2h_over25_pct: number;
  h2h_goal_tempo_score_100: number;
  match_badges: string[];
  auto_insights: string[];
}

export interface ClubTacticalPoint {
  club_id: string;
  team_name: string;
  short_code: string;
  logo_slug: string | null;
  rank: number;
  zone: string;
  dominance_score_100: number;
  dominance_pct: number;
  finishing_score_100: number;
  finishing_conv_pct: number;
  chance_quality_score_100: number;
  second_half_score_100: number;
  resilience_score_100: number;
  xg_per_shot: number | null;
  badges: string[];
}

export interface LeagueTacticalMapResponse {
  season: string;
  as_of_date: string | null;
  clubs: ClubTacticalPoint[];
}

export interface SlicedEvalRow {
  group: string;
  label: string;
  n: number;
  log_loss: number;
  rps: number;
  accuracy: number;
  note: string;
}

export interface UncertaintyRow {
  mode: string;
  target_coverage: number;
  tau: number | null;
  actual_coverage_pct: number;
  n_predicted: number;
  n_abstained: number;
  accuracy: number;
  acc_ci_low: number | null;
  acc_ci_high: number | null;
  log_loss: number;
  ll_ci_low: number | null;
  ll_ci_high: number | null;
  rps: number;
}

export interface DrawTuningRow {
  w_draw: number;
  n_draw_pred: number;
  accuracy: number;
  macro_f1: number;
  draw_precision: number;
  draw_recall: number;
  draw_f1: number;
}

export interface PostProcessingRow {
  protocol: string;
  dataset: string;
  config: string;
  log_loss: number;
  accuracy: number;
  macro_f1: number;
  draw_recall: number;
  draw_precision: number;
  n_draw_pred: number;
  verdict: string;
}

export interface SignificanceTestRow {
  test_name: string;
  comparison: string;
  metric: string;
  base_score: number;
  new_score: number;
  delta: number;
  ci_low: number;
  ci_high: number;
  p_value: number;
  significant: boolean;
  conclusion: string;
}

export interface TemporalDriftPoint {
  match_index: number;
  date: string;
  season: string;
  rolling_ll: number;
  rolling_acc: number;
}

export interface SeasonBoundary {
  season: string;
  start_index: intOrNumber;
  end_index: intOrNumber;
  n_matches: number;
}

type intOrNumber = number;

export interface DeepEvaluationResponse {
  val_season: string;
  holdout_seasons: string[];
  n_val: number;
  n_holdout: number;
  n_total: number;
  best_w_draw: number;
  opt_temperature: number;
  sliced_by_phase: SlicedEvalRow[];
  sliced_by_tier: SlicedEvalRow[];
  uncertainty_oos: UncertaintyRow[];
  uncertainty_insample: UncertaintyRow[];
  draw_tuning: DrawTuningRow[];
  post_processing: PostProcessingRow[];
  significance_tests: SignificanceTestRow[];
  temporal_drift: TemporalDriftPoint[];
  season_boundaries: SeasonBoundary[];
}
