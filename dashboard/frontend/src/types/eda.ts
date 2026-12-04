export type EdaVenue = "all" | "home" | "away";
export interface EdaSeasonTrend {
  season: string; n_matches: number; expected_matches: number; complete: boolean;
  home_win_pct: number; draw_pct: number; away_win_pct: number;
  avg_home_goals: number; avg_away_goals: number; avg_total_goals: number; home_adv_pct: number;
}
export interface EdaScoreCell { home_goals: number; away_goals: number; count: number; pct: number }
export interface EdaPossessionSeason {
  season: string; venue: "home" | "away"; n_total: number; n_valid: number;
  possession: number | null; xg: number | null; n_paired: number;
}
export interface EdaPossessionPoint {
  team: string; season: string; possession: number; xg: number; n: number;
}
export interface EdaClubSummary {
  team: string; n_matches: number; n_possession: number; n_paired: number;
  possession: number | null; xg: number | null; goals_for: number | null;
  win_pct: number | null; possession_xg_rho: number | null;
}
export interface EdaExplorerResponse {
  season: string; team: string; venue: EdaVenue; snapshot_date: string | null;
  total_matches: number; complete_seasons: number; seasons: EdaSeasonTrend[];
  score_cells: EdaScoreCell[];
  goal_distribution: { goals: number; count: number; pct: number }[];
  possession_by_season: EdaPossessionSeason[];
  possession_scatter: EdaPossessionPoint[];
  club: EdaClubSummary; notes: string[];
}
export interface EdaCoverageCell { season: string; metric: string; n_valid: number; n_total: number; coverage_pct: number }
export interface EdaAnomalySample { match_id: string; date: string; home_team: string; away_team: string; detail: string; evidence?: string[] }
export interface EdaAnomaly {
  key: string; label: string; count: number; severity: "warning" | "info";
  description: string; samples: EdaAnomalySample[];
  n_checked?: number; rule?: string; impact?: string; handling?: string;
}
export interface EdaDiagnosticsResponse {
  season: string; snapshot_date: string | null; n_matches: number;
  seasons: { season: string; n_matches: number; expected_matches: number; complete: boolean }[];
  metrics: string[]; coverage: EdaCoverageCell[]; anomalies: EdaAnomaly[];
  possession_valid: number; possession_excluded: number; notes: string[];
}
export interface EdaFeatureRow {
  feature: string; label: string; group: string; n_valid: number; coverage_pct: number;
  rho_goal_diff: number | null; rho_common: number | null;
}
export interface EdaFeatureGroup {
  group: string; n_features: number; coverage_pct: number; strongest_feature: string | null;
  strongest_rho: number | null;
}
export interface EdaFeaturesResponse {
  season: string; snapshot_date: string | null; n_matches: number; common_n: number;
  groups: EdaFeatureGroup[]; features: EdaFeatureRow[]; notes: string[];
  total_candidates: number; excluded_candidates: number;
  catalogue: EdaCatalogueFeature[]; catalogue_groups: EdaFeatureGroup[];
  correlation_features: { feature: string; label: string }[];
  correlation_matrix: {
    x: string; y: string; rho_available: number | null; n_available: number;
    rho_common: number | null; n_common: number;
  }[];
  elo_outcomes?: EdaEloOutcome[];
  conditional_comparisons?: EdaConditionalComparison[];
}
export interface EdaEloOutcome {
  label: string; n_matches: number; home_win_pct: number | null; draw_pct: number | null;
  away_win_pct: number | null; avg_goal_diff: number | null;
}
export interface EdaConditionalComparison {
  feature: string; label: string; low_threshold: number; high_threshold: number;
  all_low_n: number; all_high_n: number; all_low_home_pct: number | null; all_high_home_pct: number | null;
  balanced_low_n: number; balanced_high_n: number; balanced_low_home_pct: number | null; balanced_high_home_pct: number | null;
  all_low_elo_mean: number | null; all_high_elo_mean: number | null;
  balanced_low_elo_mean: number | null; balanced_high_elo_mean: number | null;
}
export interface EdaCatalogueFeature extends EdaFeatureRow {
  numeric: boolean; definition: string; decision: string; caution: string; available: boolean;
}
