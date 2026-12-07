import { apiErrorDetailMessage } from "@/lib/apiErrors";
import type { EdaExplorerResponse, EdaDiagnosticsResponse, EdaFeaturesResponse } from "@/types/eda";
import type {
  ReadinessEvidenceResponse,
  ReadinessIssuesResponse,
  ReadinessSummaryResponse,
} from "@/types/readiness";
import type {
  SystemClubIntelResponse,
  SystemMatchPrepResponse,
  SystemPredictionsResponse,
  SystemSeasonSimResponse,
  SystemTrackRecordResponse,
} from "@/types/system";
import type {
  ClubCompareResponse,
  ClubDetailResponse,
  DataRefreshResponse,
  DataVersionResponse,
  DeepEvaluationResponse,
  EdaResponse,
  EvaluationSummaryResponse,
  LeagueOverviewResponse,
  LeagueTacticalMapResponse,
  MetaResponse,
  GraphEloOverlapResponse,
  NetworkGraphResponse,
  PredictRequest,
  PredictResponse,
  PredictionsPageResponse,
  QaReportResponse,
  TacticalMatchupResponse,
} from "@/types/forecast";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1/${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: unknown };
      detail = apiErrorDetailMessage(body?.detail) ?? detail;
    } catch {
      // keep status message
    }
    throw new ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

export interface EdaFilters {
  season?: string;
  team?: string;
  venue?: "all" | "home" | "away";
  snapshot_date?: string;
}

function edaPath(path: string, filters: EdaFilters): string {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, value);
  });
  return `${path}${query.size ? `?${query.toString()}` : ""}`;
}

export const forecastApi = {
  getEdaExplorer: (filters: EdaFilters = {}) =>
    apiFetch<EdaExplorerResponse>(edaPath("eda/explorer", filters)),

  getEdaDiagnostics: (filters: Pick<EdaFilters, "season" | "snapshot_date"> = {}) =>
    apiFetch<EdaDiagnosticsResponse>(edaPath("eda/diagnostics", filters)),

  getEdaFeatures: (filters: Pick<EdaFilters, "season" | "snapshot_date"> = {}) =>
    apiFetch<EdaFeaturesResponse>(edaPath("eda/features", filters)),

  getMeta: () => apiFetch<MetaResponse>("meta"),

  predict: (payload: PredictRequest) =>
    apiFetch<PredictResponse>("predict", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getLeagueOverview: (season?: string) =>
    apiFetch<LeagueOverviewResponse>(
      `league/overview${season ? `?season=${encodeURIComponent(season)}` : ""}`,
    ),

  getEda: () => apiFetch<EdaResponse>("league/eda"),

  getClubDetail: (team: string, season?: string) =>
    apiFetch<ClubDetailResponse>(
      `club/detail?team=${encodeURIComponent(team)}${
        season ? `&season=${encodeURIComponent(season)}` : ""
      }`,
    ),

  getClubsCompare: (teams: string[], seasonFrom?: string, seasonTo?: string) => {
    const q = new URLSearchParams();
    q.set("teams", teams.join(","));
    if (seasonFrom) q.set("season_from", seasonFrom);
    if (seasonTo) q.set("season_to", seasonTo);
    return apiFetch<ClubCompareResponse>(`clubs/compare?${q.toString()}`);
  },

  getEvaluationSummary: () =>
    apiFetch<EvaluationSummaryResponse>("evaluation/summary"),

  getPredictions: (params: {
    season?: string;
    team?: string;
    outcome?: string;
    sort?: string;
    limit?: number;
    offset?: number;
  }) => {
    const q = new URLSearchParams();
    if (params.season) q.set("season", params.season);
    if (params.team) q.set("team", params.team);
    if (params.outcome) q.set("outcome", params.outcome);
    if (params.sort) q.set("sort", params.sort);
    if (params.limit !== undefined) q.set("limit", String(params.limit));
    if (params.offset !== undefined) q.set("offset", String(params.offset));
    return apiFetch<PredictionsPageResponse>(`evaluation/predictions?${q.toString()}`);
  },

  getNetworkGraph: (season = "all", minMeetings = 10) =>
    apiFetch<NetworkGraphResponse>(
      `network/graph?season=${encodeURIComponent(season)}&min_meetings=${minMeetings}`,
    ),

  getGraphEloOverlap: (team = "Arsenal") =>
    apiFetch<GraphEloOverlapResponse>(`network/elo-overlap?team=${encodeURIComponent(team)}`),

  getQaReport: () => apiFetch<QaReportResponse>("qa/report"),

  getDeepEvaluation: () => apiFetch<DeepEvaluationResponse>("evaluation/deep"),

  getTacticalMatchup: (params: {
    home_team: string;
    away_team: string;
    season?: string;
    match_id?: string;
  }) => {
    const q = new URLSearchParams({
      home_team: params.home_team,
      away_team: params.away_team,
    });
    if (params.season) q.set("season", params.season);
    if (params.match_id) q.set("match_id", params.match_id);
    return apiFetch<TacticalMatchupResponse>(`tactical/matchup?${q.toString()}`);
  },

  getLeagueTacticalMap: (season?: string) =>
    apiFetch<LeagueTacticalMapResponse>(
      `tactical/league-map${season ? `?season=${encodeURIComponent(season)}` : ""}`,
    ),

  getDataVersion: () => apiFetch<DataVersionResponse>("data/version"),

  refreshData: (syncHf = false, live = true) =>
    apiFetch<DataRefreshResponse>(`data/refresh?sync_hf=${syncHf}&live=${live}`, {
      method: "POST",
    }),

  getReadinessSummary: () =>
    apiFetch<ReadinessSummaryResponse>("readiness/summary"),

  getReadinessIssues: (filters?: {
    severity?: string;
    owner?: string;
    module?: string;
  }) => {
    const q = new URLSearchParams();
    if (filters?.severity) q.set("severity", filters.severity);
    if (filters?.owner) q.set("owner", filters.owner);
    if (filters?.module) q.set("module", filters.module);
    return apiFetch<ReadinessIssuesResponse>(
      `readiness/issues${q.size ? `?${q.toString()}` : ""}`,
    );
  },

  getReadinessEvidence: () =>
    apiFetch<ReadinessEvidenceResponse>("readiness/evidence"),

  getSystemPredictions: (params?: { home?: string; away?: string }) => {
    const q = new URLSearchParams();
    if (params?.home) q.set("home", params.home);
    if (params?.away) q.set("away", params.away);
    return apiFetch<SystemPredictionsResponse>(
      `system/predictions${q.size ? `?${q.toString()}` : ""}`,
    );
  },

  getSystemMatchPrep: (params?: {
    home?: string;
    away?: string;
    match_id?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.home) q.set("home", params.home);
    if (params?.away) q.set("away", params.away);
    if (params?.match_id) q.set("match_id", params.match_id);
    return apiFetch<SystemMatchPrepResponse>(
      `system/match-prep${q.size ? `?${q.toString()}` : ""}`,
    );
  },

  getSystemSeasonSimulation: () =>
    apiFetch<SystemSeasonSimResponse>("system/season-simulation"),

  getSystemClubIntel: () =>
    apiFetch<SystemClubIntelResponse>("system/club-intel"),

  getSystemTrackRecord: () =>
    apiFetch<SystemTrackRecordResponse>("system/track-record"),
};
