"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { tv6Api } from "@/lib/tv6Api";
import type { AudienceMode, PredictMode } from "@/stores/useDashboardStore";
import type { PredictionRow } from "@/types/forecast";

export function inferSeasonFromMatchId(matchId: string | null | undefined): string | null {
  if (!matchId) return null;
  const m = /^EPL_(\d{4})_(\d{4})_/.exec(matchId);
  if (!m) return null;
  return `${m[1]}/${m[2]!.slice(2)}`;
}

export interface OpenAccordionsState {
  matrix: boolean;
  comparison: boolean;
  squad: boolean;
  h2h: boolean;
}

export interface UsePrematchDataParams {
  canQuery: boolean;
  audienceMode: AudienceMode;
  predictMode: PredictMode;
  homeTeam: string;
  awayTeam: string;
  effectiveSeason: string;
  isLatestSeason?: boolean;
  inspectMatchId: string | null;
  selectedSystemMatchId?: string | null;
  openAccordions: OpenAccordionsState;
}

export function usePrematchData({
  canQuery,
  audienceMode,
  predictMode,
  homeTeam,
  awayTeam,
  effectiveSeason,
  isLatestSeason = true,
  inspectMatchId,
  selectedSystemMatchId,
  openAccordions,
}: UsePrematchDataParams) {
  const isExpert = audienceMode === "expert";
  const anyTv6AccordionOpen =
    openAccordions.comparison || openAccordions.squad || openAccordions.h2h;

  const fixturesQuery = useQuery({
    queryKey: ["tv6", "fixtures"],
    queryFn: tv6Api.getFixtures,
    staleTime: 60_000,
    enabled: canQuery && (
      predictMode === "replay" || Boolean(inspectMatchId) || anyTv6AccordionOpen || isExpert
    ),
  });

  const prematchMatchId =
    predictMode === "replay"
      ? inspectMatchId
      : (inspectMatchId ?? (isLatestSeason ? selectedSystemMatchId : null) ?? null);

  const prematchEnabled =
    canQuery &&
    (isLatestSeason || Boolean(inspectMatchId)) &&
    (audienceMode === "expert" ||
      predictMode === "replay" ||
      Boolean(inspectMatchId) ||
      anyTv6AccordionOpen);

  const prematchQuery = useQuery({
    queryKey: ["tv6", "prematch", prematchMatchId, homeTeam, awayTeam, effectiveSeason],
    queryFn: () =>
      tv6Api.getPrematch({
        matchId: prematchMatchId,
        home: homeTeam,
        away: awayTeam,
      }),
    enabled: prematchEnabled && Boolean(prematchMatchId || (homeTeam && awayTeam)),
    staleTime: 60_000,
  });

  const replaySeason =
    prematchQuery.data?.match.season ??
    inferSeasonFromMatchId(inspectMatchId) ??
    effectiveSeason;
  const replayHomeTeam = prematchQuery.data?.match.home_team ?? homeTeam;

  const predictionsQuery = useQuery({
    queryKey: [
      "evaluation",
      "predictions-for-verify",
      replaySeason,
      replayHomeTeam,
      inspectMatchId,
    ],
    queryFn: () =>
      forecastApi.getPredictions({
        season: replaySeason,
        team: replayHomeTeam,
        limit: 100,
      }),
    enabled:
      canQuery &&
      predictMode === "replay" &&
      Boolean(inspectMatchId) &&
      prematchQuery.data?.match.match_id === inspectMatchId &&
      Boolean(replaySeason && replayHomeTeam),
    staleTime: 60_000,
  });

  const verifiedPrediction: PredictionRow | null = useMemo(() => {
    if (!inspectMatchId || !predictionsQuery.data?.items?.length) return null;
    return (
      predictionsQuery.data.items.find((r) => r.match_id === inspectMatchId) ??
      null
    );
  }, [inspectMatchId, predictionsQuery.data]);

  return {
    fixturesQuery,
    prematchQuery,
    predictionsQuery,
    verifiedPrediction,
    anyTv6AccordionOpen,
    prematchEnabled,
  };
}
