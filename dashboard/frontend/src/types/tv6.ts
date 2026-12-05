// Kiểu dữ liệu cho trang Phòng phân tích trước trận (TV6).
// Khớp với dashboard/backend/app/schemas/tv6.py.

export interface Tv6PanelStatus {
  available: boolean;
  reason: string | null;
  source: string | null;
}

export interface Tv6DataSources {
  matches_source: "clean" | "repo";
  matches_file: string;
  has_clean_matches: boolean;
  has_clean_availability: boolean;
  has_lineup_history: boolean;
  last_played_date: string | null;
  notes: string[];
}

export interface Tv6Fixture {
  match_id: string;
  date: string;
  season: string | null;
  home_team: string;
  away_team: string;
  status: "upcoming" | "played";
  score: string | null;
}

export interface Tv6FixturesResponse {
  upcoming: Tv6Fixture[];
  recent_played: Tv6Fixture[];
  teams: string[];
  data_sources: Tv6DataSources;
}

export interface Tv6MatchContext {
  mode: "upcoming" | "verify" | "pair";
  match_id: string | null;
  date: string | null;
  season: string | null;
  home_team: string;
  away_team: string;
  cutoff_date: string;
  score: string | null;
}

export type Tv6Result = "W" | "D" | "L";

export interface Tv6FormMatch {
  date: string;
  opponent: string;
  venue: "H" | "A";
  gf: number;
  ga: number;
  xg: number | null;
  xga: number | null;
  result: Tv6Result;
}

export interface Tv6TeamForm {
  team: string;
  matches: Tv6FormMatch[];
  points: number;
  goals_for: number;
  goals_against: number;
  n_xg: number;
  xg_for: number | null;
  xg_against: number | null;
  finishing_delta: number | null;
  defending_delta: number | null;
  verdict: string;
}

export interface Tv6FormPanel {
  status: Tv6PanelStatus;
  window: number;
  has_xg: boolean;
  xg_label: string | null;
  home: Tv6TeamForm | null;
  away: Tv6TeamForm | null;
}

export interface Tv6ChanceMetric {
  key: string;
  label: string;
  home_for: number | null;
  home_against: number | null;
  away_for: number | null;
  away_against: number | null;
  league_avg: number | null;
  home_for_pct: number | null;
  home_against_pct: number | null;
  away_for_pct: number | null;
  away_against_pct: number | null;
}

export interface Tv6ChancesPanel {
  status: Tv6PanelStatus;
  window: number;
  season: string | null;
  n_teams: number;
  metrics: Tv6ChanceMetric[];
  insights: string[];
}

export interface Tv6AbsentPlayer {
  name: string;
  position: string | null;
  reason: string;
  status: "Out" | "Doubtful";
  minutes_share5: number | null;
  starts5: number | null;
  minutes_share_season: number | null;
  ws_rating: number | null;
}

export interface Tv6TeamAbsence {
  team: string;
  players: Tv6AbsentPlayer[];
  n_out: number;
  n_doubtful: number;
  lost_minutes_share: number | null;
  doubtful_minutes_share: number | null;
  window_matches: number;
}

export interface Tv6AbsencePanel {
  status: Tv6PanelStatus;
  home: Tv6TeamAbsence | null;
  away: Tv6TeamAbsence | null;
}

export interface Tv6RecentMatch {
  date: string;
  opponent: string;
  venue: "H" | "A";
  result: Tv6Result;
  score: string;
}

export interface Tv6TeamRest {
  team: string;
  last_match_date: string | null;
  rest_days: number | null;
  matches_14d: number | null;
  matches_21d: number | null;
  recent: Tv6RecentMatch[];
}

export interface Tv6RestBucket {
  key: string;
  label: string;
  n: number;
  home_win: number | null;
  draw: number | null;
  away_win: number | null;
  home_ppg: number | null;
}

export interface Tv6RestPanel {
  status: Tv6PanelStatus;
  match_date: string | null;
  home: Tv6TeamRest | null;
  away: Tv6TeamRest | null;
  rest_diff: number | null;
  bucket_key: string | null;
  buckets: Tv6RestBucket[];
  league_n: number;
  note: string | null;
}

export interface Tv6H2HMeeting {
  date: string;
  season: string | null;
  home_team: string;
  away_team: string;
  home_goals: number;
  away_goals: number;
  home_xg: number | null;
  away_xg: number | null;
  home_manager: string | null;
  away_manager: string | null;
  result: Tv6Result;
}

export interface Tv6FormationMatchup {
  home_shape: string;
  away_shape: string;
  n: number;
  win: number | null;
  draw: number | null;
  loss: number | null;
  ppg: number | null;
  xg_for: number | null;
  xg_against: number | null;
  seasons: string | null;
}

export interface Tv6H2HPanel {
  status: Tv6PanelStatus;
  n: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  meetings: Tv6H2HMeeting[];
  has_xg: boolean;
  home_manager: string | null;
  away_manager: string | null;
  manager_meetings: number | null;
  manager_wins: number | null;
  manager_draws: number | null;
  manager_losses: number | null;
  formation: Tv6FormationMatchup | null;
  notes: string[];
}

export interface Tv6HalftimeRow {
  state: "lead" | "level" | "trail";
  label: string;
  n: number;
  win: number | null;
  draw: number | null;
  loss: number | null;
  league_win: number | null;
  league_draw: number | null;
  league_loss: number | null;
}

export interface Tv6TeamHalftime {
  team: string;
  n: number;
  rows: Tv6HalftimeRow[];
  second_half_goal_share: number | null;
  second_half_conceded_share: number | null;
}

export interface Tv6HalftimePanel {
  status: Tv6PanelStatus;
  seasons: string[];
  league_second_half_share: number | null;
  home: Tv6TeamHalftime | null;
  away: Tv6TeamHalftime | null;
}

export interface Tv6TeamDiscipline {
  team: string;
  n: number;
  fouls_pg: number | null;
  fouls_against_pg: number | null;
  yellow_pg: number | null;
  red_pg: number | null;
}

export interface Tv6RefereeProfile {
  name: string;
  n: number;
  yellow_pg: number | null;
  red_pg: number | null;
  fouls_pg: number | null;
  home_win: number | null;
  league_yellow_pg: number | null;
  league_red_pg: number | null;
  league_fouls_pg: number | null;
  league_home_win: number | null;
  seasons: string | null;
}

export interface Tv6DisciplinePanel {
  status: Tv6PanelStatus;
  scope: string | null;
  home: Tv6TeamDiscipline | null;
  away: Tv6TeamDiscipline | null;
  league: Tv6TeamDiscipline | null;
  referee: Tv6RefereeProfile | null;
  referee_note: string | null;
}

export interface Tv6ActualStat {
  label: string;
  home: string;
  away: string;
}

export interface Tv6ActualPanel {
  score: string;
  halftime: string | null;
  result: "H" | "D" | "A";
  referee: string | null;
  stats: Tv6ActualStat[];
}

export interface Tv6PrematchResponse {
  match: Tv6MatchContext;
  data_sources: Tv6DataSources;
  form: Tv6FormPanel;
  chances: Tv6ChancesPanel;
  absences: Tv6AbsencePanel;
  rest: Tv6RestPanel;
  h2h: Tv6H2HPanel;
  halftime: Tv6HalftimePanel;
  discipline: Tv6DisciplinePanel;
  actual: Tv6ActualPanel | null;
}
