export interface TopScoreItem {
  score: string;
  probability_pct: number;
}

export interface KeyFactorItem {
  label: string;
  impact_pct: number | null;
  favor_team: string | null;
  text: string;
}

export interface SystemPredictionRow {
  match_id: string;
  season: string;
  date: string;
  kickoff_time: string | null;
  home_team: string;
  away_team: string;
  conclusion: string;
  conclusion_level: string | null;
  confidence: number;
  p_home: number;
  p_draw: number;
  p_away: number;
  pred_result: string;
  pred_home_goals: number;
  pred_away_goals: number;
  likeliest_score: string;
  top_scores: TopScoreItem[];
  exp_home_goals: number;
  exp_away_goals: number;
  hist_fav_win_rate: number | null;
  hist_fav_not_lose_rate: number | null;
  hist_n: number;
  key_factors: KeyFactorItem[];
  model_variant: string;
  data_quality_flag: string;
  flag_detail: string | null;
  is_overdue: boolean;
}

export interface SystemPairPredictionRow {
  scheduled_match_id: string | null;
  home_club_id: string;
  away_club_id: string;
  home_team: string;
  away_team: string;
  conclusion: string;
  conclusion_level: string | null;
  confidence: number;
  p_home: number;
  p_draw: number;
  p_away: number;
  pred_result: string;
  pred_home_goals: number;
  pred_away_goals: number;
  likeliest_score: string;
  top_scores: TopScoreItem[];
  exp_home_goals: number;
  exp_away_goals: number;
  hist_fav_win_rate: number | null;
  hist_fav_not_lose_rate: number | null;
  hist_n: number;
  key_factors: KeyFactorItem[];
  model_variant: string;
  data_quality_flag: string;
  flag_detail: string | null;
  home_elo: number | null;
  away_elo: number | null;
  home_position: number | null;
  away_position: number | null;
  home_form: string | null;
  away_form: string | null;
  h2h_matches: number;
  h2h_home_points: number | null;
  data_as_of: string | null;
  reference_date: string | null;
}

export interface SystemPredictionsResponse {
  available: boolean;
  readiness_verdict: string | null;
  generated_at: string | null;
  data_as_of: string | null;
  features_sha256: string | null;
  teams: string[];
  upcoming: SystemPredictionRow[];
  pair: SystemPairPredictionRow | null;
}

export interface LineupPlayerItem {
  element: number;
  name: string;
  position: string;
  p_start: number;
  rank_in_club: number;
  status: string;
  availability: string;
  start_rate5: number | null;
  days_since_played: number | null;
}

export interface FormationOvrItem {
  formation: string;
  ovr: number;
}

export interface TacticsRecommendationItem {
  club_id: string;
  team: string;
  opponent: string;
  home: boolean;
  elo_gap: number | null;
  opponent_class: string;
  recommended_stance: string;
  stance_basis: string;
  usual_formation: string;
  recommended_formation: string;
  formation_changed: boolean;
  change_reason: string;
  team_ovr_full_squad: number | null;
  team_ovr_usual_now: number | null;
  team_ovr_recommended: number | null;
  absent: string[];
  replaced: string[];
  replacements: string[];
  recommended_xi: string[];
  ovr_by_formation: FormationOvrItem[];
  explanations: string[];
  match_id: string | null;
  date: string | null;
}

export interface ClubMatchPrep {
  club_id: string;
  team: string;
  match_id: string | null;
  date: string | null;
  opponent: string | null;
  starting_xi: LineupPlayerItem[];
  bench: LineupPlayerItem[];
  absent_players: LineupPlayerItem[];
  tactics: TacticsRecommendationItem | null;
}

export interface SystemMatchPrepResponse {
  available: boolean;
  readiness_verdict: string | null;
  generated_at: string | null;
  home: ClubMatchPrep | null;
  away: ClubMatchPrep | null;
}

export interface SeasonSimRow {
  team: string;
  club_id: string;
  played: number;
  points: number;
  goal_diff: number;
  remaining_matches: number;
  exp_points: number;
  points_p10: number;
  points_p90: number;
  exp_rank: number;
  most_likely_rank: number;
  p_most_likely_rank: number;
  p_title: number;
  p_top4: number;
  p_relegation: number;
  fixtures_fallback_model: number;
}

export interface RankProbCell {
  team: string;
  club_id: string;
  rank: number;
  probability: number;
}

export interface SystemSeasonSimResponse {
  available: boolean;
  readiness_verdict: string | null;
  generated_at: string | null;
  data_as_of: string | null;
  n_sims: number;
  sigma: number | null;
  rows: SeasonSimRow[];
  rank_probs: RankProbCell[];
}

export interface StrengthRow {
  season: string;
  team: string;
  played: number;
  points: number;
  goal_diff: number;
  table_rank: number;
  pred_rest_ppg: number | null;
  true_strength_rank: number;
  rank_gap: number;
  projected_points: number | null;
  projected_rank: number;
  verdict: string;
  model_variant: string;
  missing_inputs: string[];
  elo: number | null;
  fm_xgd_pg: number | null;
  sot_diff_pg: number | null;
  bc_diff_pg: number | null;
  gd_pg: number | null;
  ppg: number | null;
}

export interface ScheduleOpponentItem {
  opponent: string;
  venue: "home" | "away" | "unknown";
}

export interface ScheduleRow {
  team: string;
  n_matches: number;
  n_home: number;
  difficulty: number | null;
  own_elo: number | null;
  first_date: string;
  last_date: string;
  opponents: ScheduleOpponentItem[];
  hardest_opponent: string;
  difficulty_rank: number;
  expected_points: number | null;
  complete_window: boolean;
  verdict: string;
}

export interface StyleMetricItem {
  key: string;
  label: string;
  z_score: number;
  rank: number;
}

export interface StyleProfileRow {
  season: string;
  team: string;
  n_matches: number;
  axis1: number | null;
  usable_axes: number[];
  similar_1: string | null;
  similar_2: string | null;
  similar_distance: number | null;
  profile: string;
  metrics: StyleMetricItem[];
}

export interface SystemClubIntelResponse {
  available: boolean;
  readiness_verdict: string | null;
  generated_at: string | null;
  strength_condition: string | null;
  style_condition: string | null;
  strength_rows: StrengthRow[];
  schedule_rows: ScheduleRow[];
  style_rows: StyleProfileRow[];
}

export interface TrackRecordItem {
  what: string;
  n: number;
  value: number | null;
  publish: boolean;
  note: string;
}

export interface CalibrationBinItem {
  outcome: string;
  bin: string;
  n: number;
  mean_prob: number | null;
  observed: number | null;
}

export interface SystemTrackRecordResponse {
  available: boolean;
  readiness_verdict: string | null;
  generated_at: string | null;
  resolved: number;
  min_resolved: number;
  publish: boolean;
  rows: TrackRecordItem[];
  calibration: CalibrationBinItem[];
  eval_summary: Record<string, unknown>;
}
