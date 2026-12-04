export interface ReadinessFileHashItem {
  file: string;
  rows: number;
  sha256: string | null;
  latest_generated_at: string | null;
  matches_report: boolean;
  is_history: boolean;
}

export interface ReadinessModuleItem {
  key: string;
  name: string;
  question: string;
  status: string;
  reasons: string[];
  features: string[];
  recommended: string[];
  waiting_on: string[];
  issue_codes: string[];
  target_tab: "predict" | "overview" | "lab";
}

export interface ReadinessSummaryResponse {
  available: boolean;
  verdict: string;
  created_at: string | null;
  hf_revision: string | null;
  data_schema_version: number | null;
  n_matches: number;
  latest_played_match: string | null;
  features_sha256: string | null;
  hash_consistent: boolean;
  checked_files_count: number;
  matched_files_count: number;
  file_hashes: ReadinessFileHashItem[];
  splits: Record<string, string>;
  modules: ReadinessModuleItem[];
  counts_by_status: Record<string, number>;
  counts_by_severity: Record<string, number>;
  counts_by_owner: Record<string, number>;
  note: string | null;
}

export interface ReadinessIssueItem {
  code: string;
  severity: string;
  owner: string;
  notify: string[];
  title: string;
  modules: string[];
  detail: string;
  evidence: string;
  action: string;
  done_when: string;
}

export interface ReadinessIssuesResponse {
  available: boolean;
  total: number;
  owners: string[];
  severities: string[];
  modules: string[];
  items: ReadinessIssueItem[];
}

export interface InfluenceTestItem {
  test_id: string;
  name: string;
  features: string;
  n_matches: number;
  eval_seasons: string;
  delta_hda: number | null;
  ci_low_hda: number | null;
  ci_high_hda: number | null;
  p_holm_hda: number | null;
  outcome_hda: string;
  delta_goals: number | null;
  ci_low_goals: number | null;
  ci_high_goals: number | null;
  p_holm_goals: number | null;
  outcome_goals: string;
}

export interface StrengthTestItem {
  test_id: string;
  name: string;
  features: string;
  n_rows: number;
  eval_seasons: string;
  r2_base: number | null;
  r2_new: number | null;
  delta_mse: number | null;
  ci_low: number | null;
  ci_high: number | null;
  outcome: string;
}

export interface StyleLoadingItem {
  feature: string;
  weight: number;
}

export interface StyleAxisItem {
  axis: number;
  explained: number;
  stability: number | null;
  usable: boolean;
  top_loadings: StyleLoadingItem[];
}

export interface PsiDriftItem {
  feature: string;
  group: string;
  status: string;
  psi_train_dev: number | null;
  psi_train_current: number | null;
  condition: string;
}

export interface TrackGateInfo {
  predictions: number;
  resolved: number;
  min_resolved: number;
  publish: boolean;
}

export interface ReadinessEvidenceResponse {
  available: boolean;
  influence_tests: InfluenceTestItem[];
  strength_tests: StrengthTestItem[];
  style_axes: StyleAxisItem[];
  style_threshold: number;
  psi_drift: PsiDriftItem[];
  track_gate: TrackGateInfo;
  feature_status_counts: Record<string, number>;
}
