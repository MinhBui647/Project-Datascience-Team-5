"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Flame,
  Grid3X3,
  History,
  RotateCcw,
  Sliders,
  Swords,
  Users,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { buildMatchBriefing } from "@/lib/briefing";
import { cn } from "@/lib/cn";
import { formatDateVi } from "@/lib/formatters";
import {
  useDashboardStore,
  ZERO_WHAT_IF,
  type PredictMode,
} from "@/stores/useDashboardStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { SegmentedControl, type SegmentOption } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import {
  SystemPredictionCard,
  WhyPredictionCard,
} from "@/features/system/SystemPredictionCard";
import { ActualPanel } from "@/features/tv6/ActualPanel";
import type { MetaResponse } from "@/types/forecast";
import { H2HTimelineAccordion } from "./H2HTimelineAccordion";
import { ScoreMatrixHeatmap } from "./ScoreMatrixHeatmap";
import { SquadFitnessAccordion } from "./SquadFitnessAccordion";
import { keepFixtureData } from "./queryContext";
import { TeamComparisonAccordion } from "./TeamComparisonAccordion";
import {
  inferSeasonFromMatchId,
  usePrematchData,
  type OpenAccordionsState,
} from "./usePrematchData";

const FEATURED_PAIRS: ReadonlyArray<{ home: string; away: string }> = [
  { home: "Manchester City", away: "Chelsea" },
  { home: "Arsenal", away: "Manchester City" },
  { home: "Liverpool", away: "Chelsea" },
  { home: "Manchester United", away: "Tottenham" },
  { home: "Newcastle", away: "Aston Villa" },
];

const PREDICT_MODE_OPTIONS: ReadonlyArray<SegmentOption<PredictMode>> = [
  { value: "upcoming", label: "Dự đoán trước trận" },
  { value: "replay", label: "Xem lại trận đã đá" },
];

const QUICK_SCENARIOS = [
  {
    label: "Chủ nhà thăng hoa",
    eloHome: 100,
    eloAway: 0,
    xgHome: 0.4,
    xgAway: 0,
    goalsHome: 0.5,
    goalsAway: 0,
  },
  {
    label: "Khách suy yếu",
    eloHome: 0,
    eloAway: -110,
    xgHome: 0,
    xgAway: -0.4,
    goalsHome: 0,
    goalsAway: -0.4,
  },
  {
    label: "Đôi công rực lửa",
    eloHome: 0,
    eloAway: 0,
    xgHome: 0,
    xgAway: 0,
    goalsHome: 0.7,
    goalsAway: 0.7,
  },
] as const;

export function PredictorView({
  meta,
  lastSyncAt,
  syncSource,
}: {
  meta?: MetaResponse;
  lastSyncAt?: string;
  syncSource?: string;
}) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const predictMode = useDashboardStore((s) => s.predictMode);
  const season = useDashboardStore((s) => s.season);
  const rawHomeTeam = useDashboardStore((s) => s.homeTeam);
  const rawAwayTeam = useDashboardStore((s) => s.awayTeam);
  const inspectMatchId = useDashboardStore((s) => s.inspectMatchId);
  const returnContext = useDashboardStore((s) => s.returnContext);
  const whatIfOpen = useDashboardStore((s) => s.whatIfOpen);
  const whatIf = useDashboardStore((s) => s.whatIf);
  const setPredictMode = useDashboardStore((s) => s.setPredictMode);
  const selectReplayMatch = useDashboardStore((s) => s.selectReplayMatch);
  const setMatchup = useDashboardStore((s) => s.setMatchup);
  const syncMatchupForMatch = useDashboardStore((s) => s.syncMatchupForMatch);
  const swapMatchup = useDashboardStore((s) => s.swapMatchup);
  const setWhatIfOpen = useDashboardStore((s) => s.setWhatIfOpen);
  const setWhatIf = useDashboardStore((s) => s.setWhatIf);
  const resetWhatIf = useDashboardStore((s) => s.resetWhatIf);
  const goBackToReturnContext = useDashboardStore((s) => s.goBackToReturnContext);

  const isExpert = audienceMode === "expert";
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");

  // 4 Controlled Accordions (expanded by default in Expert mode, collapsed in General mode)
  const [accordionOverrides, setAccordionOverrides] = useState<{
    audienceMode: typeof audienceMode;
    state: Partial<OpenAccordionsState>;
  }>({ audienceMode, state: {} });

  const openAccordions = useMemo<OpenAccordionsState>(() => {
    const overrides =
      accordionOverrides.audienceMode === audienceMode
        ? accordionOverrides.state
        : {};
    return {
      matrix: overrides.matrix ?? isExpert,
      comparison: overrides.comparison ?? isExpert,
      squad: overrides.squad ?? isExpert,
      h2h: overrides.h2h ?? isExpert,
    };
  }, [accordionOverrides, audienceMode, isExpert]);

  const setAccordionOpen = (key: keyof OpenAccordionsState, next: boolean) => {
    setAccordionOverrides((prev) => {
      const base = prev.audienceMode === audienceMode ? prev.state : {};
      const currentVal = base[key] ?? isExpert;
      if (currentVal === next) return prev;
      return {
        audienceMode,
        state: { ...base, [key]: next },
      };
    });
  };

  const effectiveSeason =
    (predictMode === "replay" ? inferSeasonFromMatchId(inspectMatchId) : null) ||
    season ||
    meta?.latest_season ||
    "";
  const isLatestSeason = Boolean(
    meta?.latest_season && effectiveSeason === meta.latest_season,
  );

  const availableTeams = useMemo(
    () =>
      meta?.season_teams[effectiveSeason] ??
      meta?.clubs.map((c) => c.team_name) ?? [
        "Arsenal",
        "Manchester City",
        "Liverpool",
        "Chelsea",
      ],
    [meta, effectiveSeason],
  );

  // Never override historical/relegated replay teams (e.g. Luton Town)
  const isReplayOrSpecificMatch =
    predictMode === "replay" || inspectMatchId !== null;
  const homeTeam = isReplayOrSpecificMatch
    ? rawHomeTeam
    : availableTeams.includes(rawHomeTeam)
      ? rawHomeTeam
      : (availableTeams[0] ?? "Arsenal");
  const awayTeam = isReplayOrSpecificMatch
    ? rawAwayTeam
    : availableTeams.includes(rawAwayTeam) && rawAwayTeam !== homeTeam
      ? rawAwayTeam
      : (availableTeams.find((t) => t !== homeTeam) ??
        availableTeams[1] ??
        "Manchester City");

  // Keep store/URL synchronized if switching seasons invalidates stored home/away teams (upcoming free-pair only)
  useEffect(() => {
    if (predictMode === "replay" || inspectMatchId !== null) return;
    if (!meta || availableTeams.length < 2) return;
    if (rawHomeTeam !== homeTeam || rawAwayTeam !== awayTeam) {
      setMatchup(homeTeam, awayTeam);
    }
  }, [
    predictMode,
    inspectMatchId,
    meta,
    availableTeams.length,
    rawHomeTeam,
    rawAwayTeam,
    homeTeam,
    awayTeam,
    setMatchup,
  ]);

  const featuredCards = useMemo(() => {
    const valid = FEATURED_PAIRS.filter(
      (p) => availableTeams.includes(p.home) && availableTeams.includes(p.away),
    );
    if (valid.length >= 2) return valid;
    const fallback: Array<{ home: string; away: string }> = [];
    for (let i = 0; i + 1 < Math.min(8, availableTeams.length); i += 2) {
      fallback.push({ home: availableTeams[i]!, away: availableTeams[i + 1]! });
    }
    return fallback;
  }, [availableTeams]);

  const effectiveWhatIf = predictMode === "replay" ? ZERO_WHAT_IF : whatIf;
  const whatIfDirty =
    predictMode === "upcoming" &&
    (effectiveWhatIf.eloHome !== 0 ||
      effectiveWhatIf.eloAway !== 0 ||
      effectiveWhatIf.xgHome !== 0 ||
      effectiveWhatIf.xgAway !== 0 ||
      effectiveWhatIf.goalsHome !== 0 ||
      effectiveWhatIf.goalsAway !== 0);

  // Reset applies immediately; slider changes wait 120ms before requesting a prediction.
  const [delayedWhatIf, setDelayedWhatIf] = useState(effectiveWhatIf);
  const debouncedWhatIf = whatIfDirty ? delayedWhatIf : ZERO_WHAT_IF;
  useEffect(() => {
    const timer = setTimeout(
      () => setDelayedWhatIf(effectiveWhatIf),
      whatIfDirty ? 120 : 0,
    );
    return () => clearTimeout(timer);
  }, [effectiveWhatIf, whatIfDirty]);

  const canQuery =
    Boolean(meta) &&
    Boolean(effectiveSeason) &&
    homeTeam !== awayTeam &&
    Boolean(homeTeam && awayTeam);

  // Official 4a system predictions (upcoming mode & latest season only)
  const systemQuery = useQuery({
    queryKey: ["system", "predictions", homeTeam, awayTeam],
    queryFn: () =>
      forecastApi.getSystemPredictions({ home: homeTeam, away: awayTeam }),
    staleTime: 60_000,
    enabled: canQuery && predictMode === "upcoming" && isLatestSeason,
  });

  // Lazy-loaded TV6 prematch + fixtures + replay verification predictions
  const { fixturesQuery, prematchQuery, predictionsQuery, verifiedPrediction } =
    usePrematchData({
      canQuery,
      audienceMode,
      predictMode,
      homeTeam,
      awayTeam,
      effectiveSeason,
      isLatestSeason,
      inspectMatchId,
      selectedSystemMatchId: isLatestSeason
        ? (systemQuery.data?.pair?.scheduled_match_id ??
            systemQuery.data?.upcoming?.find(
              (m) => m.home_team === homeTeam && m.away_team === awayTeam,
            )?.match_id ??
            null)
        : null,
      openAccordions,
    });

  // When a specific match_id is requested (e.g. replay deep link without &home=&away=),
  // wait until (homeTeam, awayTeam) are confirmed for that match_id before firing /predict, /tactical/matchup, or /system/match-prep.
  const matchTeamsConfirmed =
    !inspectMatchId ||
    (!prematchQuery.isPlaceholderData &&
      prematchQuery.data?.match.match_id === inspectMatchId &&
      prematchQuery.data.match.home_team === homeTeam &&
      prematchQuery.data.match.away_team === awayTeam) ||
    Boolean(
      fixturesQuery.data?.recent_played?.some(
        (m) =>
          m.match_id === inspectMatchId &&
          m.home_team === homeTeam &&
          m.away_team === awayTeam,
      ),
    ) ||
    Boolean(
      fixturesQuery.data?.upcoming?.some(
        (m) =>
          m.match_id === inspectMatchId &&
          m.home_team === homeTeam &&
          m.away_team === awayTeam,
      ),
    ) ||
    Boolean(
      systemQuery.data?.upcoming?.some(
        (m) =>
          m.match_id === inspectMatchId &&
          m.home_team === homeTeam &&
          m.away_team === awayTeam,
      ),
    ) ||
    Boolean(
      predictionsQuery.data?.items?.some(
        (r) =>
          r.match_id === inspectMatchId &&
          r.home_team === homeTeam &&
          r.away_team === awayTeam,
      ),
    ) ||
    (!prematchQuery.isPlaceholderData && prematchQuery.isError);

  // /api/v1/predict and /api/v1/tactical/matchup only accept played match_ids (replay mode);
  // upcoming scheduled match_ids are resolved by TV6 /prematch and /system/match-prep.
  const replayMatchId =
    predictMode === "replay" ? (inspectMatchId ?? undefined) : undefined;
  const replayMatchKey = replayMatchId ?? null;

  // Main interactive prediction query (zero deltas in replay mode)
  const query = useQuery({
    queryKey: [
      "predict",
      homeTeam,
      awayTeam,
      effectiveSeason,
      replayMatchKey,
      debouncedWhatIf.eloHome,
      debouncedWhatIf.eloAway,
      debouncedWhatIf.xgHome,
      debouncedWhatIf.xgAway,
      debouncedWhatIf.goalsHome,
      debouncedWhatIf.goalsAway,
    ],
    queryFn: () =>
      forecastApi.predict({
        home_team: homeTeam,
        away_team: awayTeam,
        season: effectiveSeason || undefined,
        match_id: replayMatchId,
        elo_delta_home: debouncedWhatIf.eloHome,
        elo_delta_away: debouncedWhatIf.eloAway,
        xg_delta_home: debouncedWhatIf.xgHome,
        xg_delta_away: debouncedWhatIf.xgAway,
        goals_delta_home: debouncedWhatIf.goalsHome,
        goals_delta_away: debouncedWhatIf.goalsAway,
      }),
    placeholderData: (previousData, previousQuery) => keepFixtureData(
      previousData, previousQuery, [homeTeam, awayTeam, effectiveSeason, replayMatchKey],
    ),
    enabled: canQuery && matchTeamsConfirmed,
  });

  // Baseline query (zero deltas) for Before -> After live delta inside Hero
  const baseQuery = useQuery({
    queryKey: [
      "predict",
      homeTeam,
      awayTeam,
      effectiveSeason,
      replayMatchKey,
      0,
      0,
      0,
      0,
      0,
      0,
    ],
    queryFn: () =>
      forecastApi.predict({
        home_team: homeTeam,
        away_team: awayTeam,
        season: effectiveSeason || undefined,
        match_id: replayMatchId,
        elo_delta_home: 0,
        elo_delta_away: 0,
        xg_delta_home: 0,
        xg_delta_away: 0,
        goals_delta_home: 0,
        goals_delta_away: 0,
      }),
    placeholderData: (previousData, previousQuery) => keepFixtureData(
      previousData, previousQuery, [homeTeam, awayTeam, effectiveSeason, replayMatchKey],
    ),
    enabled: canQuery && predictMode === "upcoming" && matchTeamsConfirmed,
  });

  // Pre-match 7-axis tactical profile (fetched when Expert or Comparison accordion opens)
  const tacticalQuery = useQuery({
    queryKey: [
      "tactical-matchup",
      homeTeam,
      awayTeam,
      effectiveSeason,
      replayMatchKey,
    ],
    queryFn: () =>
      forecastApi.getTacticalMatchup({
        home_team: homeTeam,
        away_team: awayTeam,
        season: effectiveSeason || undefined,
        match_id: replayMatchId,
      }),
    placeholderData: (previousData, previousQuery) => keepFixtureData(
      previousData, previousQuery, [homeTeam, awayTeam, effectiveSeason, replayMatchKey],
    ),
    enabled:
      canQuery &&
      matchTeamsConfirmed &&
      (isExpert || openAccordions.comparison),
  });

  // Lifecycle Guard: Auto-select recent_played[0] when entering replay without inspectMatchId
  useEffect(() => {
    if (predictMode !== "replay" || inspectMatchId !== null) return;
    const firstPlayed = fixturesQuery.data?.recent_played?.find(
      (match) => (match.season ?? inferSeasonFromMatchId(match.match_id)) === effectiveSeason,
    );
    if (!firstPlayed) return;
    selectReplayMatch(
      firstPlayed.match_id,
      firstPlayed.home_team,
      firstPlayed.away_team,
      firstPlayed.season ?? inferSeasonFromMatchId(firstPlayed.match_id),
    );
  }, [predictMode, inspectMatchId, effectiveSeason, fixturesQuery.data, selectReplayMatch]);

  // Lifecycle Guard: Upgrade "upcoming" -> "replay" if inspectMatchId is confirmed already played,
  // and sync matchup teams if an upcoming match= deep link lacks home/away params.
  useEffect(() => {
    if (predictMode !== "upcoming" || !inspectMatchId) return;
    const playedMatch = fixturesQuery.data?.recent_played?.find(
      (m) => m.match_id === inspectMatchId,
    );
    if (playedMatch) {
      selectReplayMatch(
        playedMatch.match_id,
        playedMatch.home_team,
        playedMatch.away_team,
        playedMatch.season ?? inferSeasonFromMatchId(playedMatch.match_id),
      );
      return;
    }
    const upcomingMatch = fixturesQuery.data?.upcoming?.find(
      (m) => m.match_id === inspectMatchId,
    );
    if (upcomingMatch) {
      if (
        rawHomeTeam !== upcomingMatch.home_team ||
        rawAwayTeam !== upcomingMatch.away_team
      ) {
        syncMatchupForMatch(inspectMatchId, upcomingMatch.home_team, upcomingMatch.away_team, upcomingMatch.season);
      }
      return;
    }
    if (
      !prematchQuery.isPlaceholderData &&
      prematchQuery.data?.match.match_id === inspectMatchId
    ) {
      if (prematchQuery.data.match.mode === "verify") {
        selectReplayMatch(
          prematchQuery.data.match.match_id ?? inspectMatchId,
          prematchQuery.data.match.home_team,
          prematchQuery.data.match.away_team,
          prematchQuery.data.match.season ?? inferSeasonFromMatchId(inspectMatchId),
        );
      } else if (
        rawHomeTeam !== prematchQuery.data.match.home_team ||
        rawAwayTeam !== prematchQuery.data.match.away_team
      ) {
        syncMatchupForMatch(
          inspectMatchId,
          prematchQuery.data.match.home_team,
          prematchQuery.data.match.away_team,
          prematchQuery.data.match.season,
        );
      }
    }
  }, [
    predictMode,
    inspectMatchId,
    rawHomeTeam,
    rawAwayTeam,
    fixturesQuery.data,
    prematchQuery.data,
    prematchQuery.isPlaceholderData,
    selectReplayMatch,
    syncMatchupForMatch,
  ]);

  // Lifecycle Guard: Sync homeTeam/awayTeam/season from prematchQuery if replay deep link omitted home/away
  useEffect(() => {
    if (
      predictMode !== "replay" ||
      !inspectMatchId ||
      !prematchQuery.data ||
      prematchQuery.isPlaceholderData
    ) {
      return;
    }
    const m = prematchQuery.data.match;
    if (m.match_id !== inspectMatchId) return;
    if (
      m.home_team !== rawHomeTeam ||
      m.away_team !== rawAwayTeam ||
      (m.season && m.season !== season)
    ) {
      selectReplayMatch(
        inspectMatchId,
        m.home_team,
        m.away_team,
        m.season ?? inferSeasonFromMatchId(inspectMatchId),
      );
    }
  }, [
    predictMode,
    inspectMatchId,
    prematchQuery.data,
    prematchQuery.isPlaceholderData,
    rawHomeTeam,
    rawAwayTeam,
    season,
    selectReplayMatch,
  ]);

  const data = query.data;
  const baseline = baseQuery.data;
  const briefing = useMemo(
    () => (data ? buildMatchBriefing(data, isExpert) : null),
    [data, isExpert],
  );

  const handleCopyBrief = async () => {
    if (!briefing) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(briefing.shareText);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      setCopyState("copied");
      setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = briefing.shareText;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        setCopyState(ok ? "copied" : "error");
      } catch {
        setCopyState("error");
      }
      setTimeout(() => setCopyState("idle"), 2500);
    }
  };

  const syncTimeShort =
    lastSyncAt && lastSyncAt.length >= 16 ? lastSyncAt.slice(11, 16) : null;
  const syncTitle = [
    lastSyncAt ? `Kiểm tra trực tuyến lúc ${lastSyncAt}` : null,
    syncSource ? `Nguồn: ${syncSource}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const temporalBadge =
    predictMode === "replay" || data?.prediction_mode === "pre_match_replay" ? (
      <Badge tone="warning">
        Replay trước trận (
        {prematchQuery.data?.match.cutoff_date ??
          data?.snapshot_date ??
          "trước giờ bóng lăn"}
        )
      </Badge>
    ) : (
      <span title={syncTitle || undefined}>
        <Badge tone="positive">
          <span
            className="h-1.5 w-1.5 rounded-full bg-positive-mark animate-pulse"
            aria-hidden
          />
          <span>
            Trực tuyến · Dữ liệu đến{" "}
            {data?.snapshot_date ?? meta?.latest_match_date ?? "—"}
            {syncTimeShort ? ` · Kiểm tra ${syncTimeShort}` : ""}
          </span>
        </Badge>
      </span>
    );

  // Vùng 1 Quick-select value computation (namespaced to prevent featured vs upcoming collision)
  const systemUpcoming = useMemo(
    () => systemQuery.data?.upcoming ?? [],
    [systemQuery.data?.upcoming],
  );
  const quickSelectValue = useMemo(() => {
    if (inspectMatchId && systemUpcoming.some((m) => m.match_id === inspectMatchId)) {
      return `upcoming:${inspectMatchId}`;
    }
    const matchedFeatured = featuredCards.find(
      (p) => p.home === homeTeam && p.away === awayTeam,
    );
    if (matchedFeatured && !inspectMatchId) {
      return `featured:${matchedFeatured.home}::${matchedFeatured.away}`;
    }
    return "";
  }, [inspectMatchId, systemUpcoming, featuredCards, homeTeam, awayTeam]);

  // Vùng 1 Replay played-match selector options + synthetic fallback (P-02)
  const recentPlayed = fixturesQuery.data?.recent_played ?? [];
  const hasInspectInRecent = Boolean(
    inspectMatchId && recentPlayed.some((m) => m.match_id === inspectMatchId),
  );
  const syntheticReplayOption = useMemo(() => {
    if (predictMode !== "replay" || !inspectMatchId || hasInspectInRecent) {
      return null;
    }
    const dDate =
      prematchQuery.data?.match.date ??
      verifiedPrediction?.date ??
      data?.actual_match?.date ??
      null;
    const dHome =
      prematchQuery.data?.match.home_team ??
      verifiedPrediction?.home_team ??
      homeTeam;
    const dAway =
      prematchQuery.data?.match.away_team ??
      verifiedPrediction?.away_team ??
      awayTeam;
    const dScore =
      prematchQuery.data?.actual?.score ??
      prematchQuery.data?.match.score ??
      verifiedPrediction?.true_score ??
      data?.actual_match?.score ??
      "vs";
    const datePrefix = dDate ? formatDateVi(dDate) : effectiveSeason || "Lịch sử";
    return {
      match_id: inspectMatchId,
      label: `${datePrefix} · ${dHome} ${dScore} ${dAway}`.replace(/\s+/g, " ").trim(),
    };
  }, [
    predictMode,
    inspectMatchId,
    hasInspectInRecent,
    prematchQuery.data,
    verifiedPrediction,
    data?.actual_match,
    homeTeam,
    awayTeam,
    effectiveSeason,
  ]);

  const effectiveMatchIdForSquad =
    predictMode === "replay"
      ? inspectMatchId
      : (inspectMatchId ??
        systemUpcoming.find(
          (m) => m.home_team === homeTeam && m.away_team === awayTeam,
        )?.match_id ??
        null);

  return (
    <div className="space-y-5">
      {returnContext ? (
        <div>
          <button
            type="button"
            onClick={goBackToReturnContext}
            className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-subtle hover:text-ink cursor-pointer transition-colors"
          >
            <ArrowLeft size={13} />
            <span>Quay lại {returnContext.label}</span>
          </button>
        </div>
      ) : null}

      <PageHeader
        title="Phân tích & Dự đoán Trận đấu"
        description={
          isExpert
            ? `Suy luận trực tiếp từ final_models.joblib (Poisson + Dixon–Coles + M3 LR, mùa ${effectiveSeason || "mới nhất"}, thuần dữ liệu bóng đá).`
            : `Chọn 2 đội bất kỳ ở mùa ${effectiveSeason || "mới nhất"} để xem xác suất Thắng/Hòa/Thua, tỷ số dễ xảy ra và thử kịch bản giả định.`
        }
        badges={
          <>
            <Badge tone="info">
              {isExpert
                ? `${meta?.model_name ?? "M3 LR 6 + lam_diff"} · ρ = ${data ? data.rho.toFixed(4) : "—"}`
                : "Mô hình thống kê"}
            </Badge>
            {temporalBadge}
          </>
        }
        rightSlot={
          briefing ? (
            <button
              type="button"
              onClick={handleCopyBrief}
              className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer transition-colors"
            >
              {copyState === "copied" ? (
                <>
                  <Check size={13} className="text-positive-ink" />
                  <span className="text-positive-ink">Đã sao chép nhận định</span>
                </>
              ) : copyState === "error" ? (
                <>
                  <AlertCircle size={13} className="text-negative-ink" />
                  <span className="text-negative-ink">Không thể tự động sao chép</span>
                </>
              ) : (
                <>
                  <Copy size={13} />
                  <span>Sao chép nhận định</span>
                </>
              )}
            </button>
          ) : null
        }
      />

      {/* ================================================================= */}
      {/* VÙNG 1 — PredictSelectorCard                                      */}
      {/* ================================================================= */}
      <section className="dash-card" aria-label="Bộ chọn trận đấu">
        <div className="dash-card-header">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
            {predictMode === "upcoming" ? (
              <Flame size={14} className="text-warning-ink" />
            ) : (
              <History size={14} className="text-info-ink" />
            )}
            <span>
              {predictMode === "upcoming"
                ? `Chọn cặp đấu hoặc trận sắp đá (${effectiveSeason || "..."})`
                : "Xem lại & kiểm chứng trận đã đá"}
            </span>
          </div>
          <SegmentedControl
            options={PREDICT_MODE_OPTIONS}
            value={predictMode}
            onChange={setPredictMode}
            ariaLabel="Chế độ dự đoán trận đấu"
          />
        </div>

        <div className="dash-card-body space-y-4">
          {predictMode === "upcoming" ? (
            <>
              {/* Quick-select from Featured + 51 upcoming fixtures */}
              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-ink-muted inline-flex items-center gap-1.5">
                  <Calendar size={13} className="text-positive-ink" />
                  <span>
                    Chọn nhanh trận cầu tâm điểm hoặc lịch sắp đá (
                    {systemUpcoming.length} trận)
                  </span>
                </span>
                <select
                  aria-label="Chọn nhanh trận sắp đá"
                  value={quickSelectValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    if (val.startsWith("featured:")) {
                      const rest = val.slice("featured:".length);
                      const [h, a] = rest.split("::");
                      if (h && a) {
                        useDashboardStore.setState({
                          activeTab: "predict",
                          predictMode: "upcoming",
                          ...(meta?.latest_season ? { season: meta.latest_season } : {}),
                          homeTeam: h,
                          awayTeam: a,
                          whatIf: ZERO_WHAT_IF,
                          inspectMatchId: null,
                          returnContext: null,
                        });
                      }
                      return;
                    }
                    if (val.startsWith("upcoming:")) {
                      const matchId = val.slice("upcoming:".length);
                      const played = fixturesQuery.data?.recent_played?.find(
                        (p) => p.match_id === matchId,
                      );
                      if (played) {
                        selectReplayMatch(
                          played.match_id,
                          played.home_team,
                          played.away_team,
                          played.season ?? inferSeasonFromMatchId(played.match_id),
                        );
                        return;
                      }
                      const m = systemUpcoming.find((u) => u.match_id === matchId);
                      if (m) {
                        const targetSeason =
                          m.season ||
                          inferSeasonFromMatchId(m.match_id) ||
                          meta?.latest_season;
                        useDashboardStore.setState({
                          activeTab: "predict",
                          predictMode: "upcoming",
                          ...(targetSeason ? { season: targetSeason } : {}),
                          homeTeam: m.home_team,
                          awayTeam: m.away_team,
                          inspectMatchId: m.match_id,
                          whatIf: ZERO_WHAT_IF,
                          returnContext: null,
                        });
                      }
                    }
                  }}
                  className="w-full min-h-[44px] md:min-h-[40px] rounded-lg border border-hairline bg-subtle px-3 py-2 text-sm font-medium text-ink outline-none focus:border-positive-mark"
                >
                  <option value="">— Chọn nhanh trận —</option>
                  <optgroup label="Trận cầu tâm điểm">
                    {featuredCards.map((p) => (
                      <option
                        key={`featured:${p.home}::${p.away}`}
                        value={`featured:${p.home}::${p.away}`}
                      >
                        {p.home} vs {p.away}
                      </option>
                    ))}
                  </optgroup>
                  {systemUpcoming.length > 0 ? (
                    <optgroup label={`Lịch sắp đá (${systemUpcoming.length} trận)`}>
                      {systemUpcoming.map((m) => (
                        <option
                          key={`upcoming:${m.match_id}`}
                          value={`upcoming:${m.match_id}`}
                        >
                          {formatDateVi(m.date)}
                          {m.kickoff_time ? ` · ${m.kickoff_time}` : ""} · {m.home_team} vs{" "}
                          {m.away_team}
                          {m.is_overdue ? " (Chờ kết quả)" : ""}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              </label>

              {/* Home / Swap / Away Selectors */}
              <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-end gap-3">
                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-ink-muted">
                    Đội chủ nhà (Home)
                  </span>
                  <select
                    aria-label="Đội chủ nhà"
                    value={homeTeam}
                    onChange={(e) => setMatchup(e.target.value, awayTeam)}
                    className="w-full min-h-[44px] md:min-h-[40px] rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-positive-mark"
                  >
                    {availableTeams.map((t) => (
                      <option key={t} value={t} disabled={t === awayTeam}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={swapMatchup}
                  aria-label="Đổi sân nhà và sân khách"
                  title="Đổi sân nhà / sân khách"
                  className="inline-flex min-h-[44px] min-w-[44px] md:min-h-10 md:h-10 items-center justify-center rounded-lg border border-hairline bg-subtle px-3 text-ink-secondary hover:text-ink hover:border-hairline-strong cursor-pointer"
                >
                  <ArrowLeftRight size={16} />
                </button>

                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-ink-muted">
                    Đội khách (Away)
                  </span>
                  <select
                    aria-label="Đội khách"
                    value={awayTeam}
                    onChange={(e) => setMatchup(homeTeam, e.target.value)}
                    className="w-full min-h-[44px] md:min-h-[40px] rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-info-mark"
                  >
                    {availableTeams.map((t) => (
                      <option key={t} value={t} disabled={t === homeTeam}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-ink-muted">
                  Chọn trận đã đá để xem lại dự báo trước giờ bóng lăn &amp; kết quả thực tế
                </span>
                <select
                  aria-label="Chọn trận đã đá để xem lại"
                  value={
                    hasInspectInRecent || syntheticReplayOption
                      ? (inspectMatchId ?? "")
                      : ""
                  }
                  onChange={(e) => {
                    const id = e.target.value;
                    if (!id) return;
                    const found = recentPlayed.find((m) => m.match_id === id);
                    if (found) {
                      selectReplayMatch(
                        found.match_id,
                        found.home_team,
                        found.away_team,
                        found.season ?? inferSeasonFromMatchId(found.match_id),
                      );
                    }
                  }}
                  className="w-full min-h-[44px] md:min-h-[40px] rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-info-mark"
                >
                  <option value="" disabled>
                    {fixturesQuery.isLoading
                      ? "Đang tải danh sách trận đã đá..."
                      : "— Chọn trận đã đá —"}
                  </option>
                  {syntheticReplayOption ? (
                    <option value={syntheticReplayOption.match_id}>
                      {syntheticReplayOption.label}
                    </option>
                  ) : null}
                  {recentPlayed.map((m) => (
                    <option key={m.match_id} value={m.match_id}>
                      {formatDateVi(m.date)} · {m.home_team} {m.score ?? "vs"}{" "}
                      {m.away_team}
                    </option>
                  ))}
                </select>
              </label>
              {fixturesQuery.isError ? (
                <ErrorBanner
                  title="Không tải được danh sách trận đã đá"
                  message={
                    fixturesQuery.error instanceof Error
                      ? fixturesQuery.error.message
                      : "Lỗi gọi API."
                  }
                  onRetry={() => void fixturesQuery.refetch()}
                />
              ) : null}
            </div>
          )}
        </div>

        {/* Thin non-intrusive background fetch progress bar */}
        <div className="lab-top-progress">
          {query.isFetching ||
          (predictMode === "upcoming" && isLatestSeason && systemQuery.isFetching) ||
          (predictMode === "replay" &&
            (prematchQuery.isFetching || predictionsQuery.isFetching)) ? (
            <div className="lab-top-progress-bar" />
          ) : null}
        </div>
      </section>

      {/* ================================================================= */}
      {/* VÙNG 2 — UnifiedPredictionHero                                    */}
      {/* ================================================================= */}
      <SystemPredictionCard
        homeTeam={homeTeam}
        awayTeam={awayTeam}
        predictMode={predictMode}
        isLatestSeason={isLatestSeason}
        whatIfDirty={whatIfDirty}
        whatIfOpen={whatIfOpen}
        onResetWhatIf={resetWhatIf}
        predictData={data}
        baselinePredictData={baseline}
        isPredictLoading={query.isLoading}
        isPredictError={query.isError}
        predictError={query.error as Error | null}
        onRetryPredict={() => void query.refetch()}
        systemData={isLatestSeason ? systemQuery.data : undefined}
        isSystemLoading={isLatestSeason ? systemQuery.isLoading : false}
        isSystemError={isLatestSeason ? systemQuery.isError : false}
        systemError={
          isLatestSeason ? (systemQuery.error as Error | null) : null
        }
        onRetrySystem={() => void systemQuery.refetch()}
        verifiedPrediction={verifiedPrediction}
        isLoadingVerifiedPrediction={predictionsQuery.isLoading}
        prematchData={prematchQuery.data}
        matrixTopScores={
          !query.isPlaceholderData &&
          data?.top_scores &&
          data.home_club.team_name === homeTeam &&
          data.away_club.team_name === awayTeam &&
          (predictMode === "replay" ||
            !meta?.latest_season ||
            data.season === meta.latest_season)
            ? data.top_scores.slice(0, 3).map((s) => ({
                score: s.score,
                probability_pct: Number((s.probability * 100).toFixed(1)),
              }))
            : undefined
        }
      />

      {/* ================================================================= */}
      {/* VÙNG 3 — "Vì sao" (Upcoming key_factors / Replay signals)         */}
      {/* ================================================================= */}
      <WhyPredictionCard
        predictMode={predictMode}
        isLatestSeason={isLatestSeason}
        homeTeam={homeTeam}
        awayTeam={awayTeam}
        whatIfDirty={whatIfDirty}
        predictData={data}
        systemData={isLatestSeason ? systemQuery.data : undefined}
        prematchData={prematchQuery.data}
        prematchLoading={prematchQuery.isLoading}
      />

      {/* ================================================================= */}
      {/* VÙNG 4 — WhatIfDrawerInline (ONLY in upcoming mode)               */}
      {/* ================================================================= */}
      {predictMode === "upcoming" ? (
        <section
          aria-label="Thử giả định (What-If)"
          className="rounded-xl border border-hairline bg-surface"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <button
              type="button"
              onClick={() => setWhatIfOpen(!whatIfOpen)}
              aria-expanded={whatIfOpen}
              className={cn(
                "inline-flex min-h-[44px] md:min-h-[34px] items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors",
                whatIfOpen || whatIfDirty
                  ? "border-info-border bg-info-bg text-info-ink"
                  : "border-hairline bg-subtle text-ink hover:border-hairline-strong",
              )}
            >
              <Sliders size={14} />
              <span>Thử giả định (What-If)</span>
              {whatIfDirty ? (
                <Badge tone="warning" size="sm">
                  Đang áp dụng
                </Badge>
              ) : null}
              <ChevronDown
                size={14}
                className={cn(
                  "text-ink-muted transition-transform duration-200",
                  whatIfOpen && "rotate-180",
                )}
              />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {whatIfDirty ? (
                <button
                  type="button"
                  onClick={resetWhatIf}
                  className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>Đặt lại gốc</span>
                </button>
              ) : null}
              <span className="text-xs text-ink-muted">
                {whatIfOpen
                  ? "Kéo thanh trượt để cập nhật trực tiếp khối kết quả ở trên"
                  : "Mô phỏng biến động sức mạnh, cơ hội (xG) và nhịp ghi bàn"}
              </span>
            </div>
          </div>

          {whatIfOpen ? (
            <div className="border-t border-hairline px-4 py-4 space-y-4 lab-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-info-ink mr-1">
                    Kịch bản nhanh:
                  </span>
                  {QUICK_SCENARIOS.map((sc) => (
                    <button
                      key={sc.label}
                      type="button"
                      onClick={() =>
                        setWhatIf({
                          eloHome: sc.eloHome,
                          eloAway: sc.eloAway,
                          xgHome: sc.xgHome,
                          xgAway: sc.xgAway,
                          goalsHome: sc.goalsHome,
                          goalsAway: sc.goalsAway,
                        })
                      }
                      className="inline-flex min-h-[44px] md:min-h-[28px] items-center rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary hover:border-hairline-strong hover:text-ink cursor-pointer"
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={resetWhatIf}
                  className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer px-2"
                >
                  <RotateCcw size={12} />
                  <span>Đặt lại gốc</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <label className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      {homeTeam} · {isExpert ? "Δ Elo" : "Phong độ tinh thần"}
                    </span>
                    <span className="font-mono font-semibold text-positive-ink">
                      {whatIf.eloHome > 0 ? `+${whatIf.eloHome}` : whatIf.eloHome}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-150}
                    max={150}
                    step={10}
                    value={whatIf.eloHome}
                    onChange={(e) => setWhatIf({ eloHome: Number(e.target.value) })}
                    className="lab-range"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      {awayTeam} · {isExpert ? "Δ Elo" : "Phong độ tinh thần"}
                    </span>
                    <span className="font-mono font-semibold text-info-ink">
                      {whatIf.eloAway > 0 ? `+${whatIf.eloAway}` : whatIf.eloAway}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-150}
                    max={150}
                    step={10}
                    value={whatIf.eloAway}
                    onChange={(e) => setWhatIf({ eloAway: Number(e.target.value) })}
                    className="lab-range lab-range-violet"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      {homeTeam} · {isExpert ? "Δ xG5" : "Chất lượng cơ hội"}
                    </span>
                    <span className="font-mono font-semibold text-positive-ink">
                      {whatIf.xgHome > 0
                        ? `+${whatIf.xgHome.toFixed(1)}`
                        : whatIf.xgHome.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.8}
                    max={0.8}
                    step={0.1}
                    value={whatIf.xgHome}
                    onChange={(e) => setWhatIf({ xgHome: Number(e.target.value) })}
                    className="lab-range"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      {awayTeam} · {isExpert ? "Δ xG5" : "Chất lượng cơ hội"}
                    </span>
                    <span className="font-mono font-semibold text-info-ink">
                      {whatIf.xgAway > 0
                        ? `+${whatIf.xgAway.toFixed(1)}`
                        : whatIf.xgAway.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-0.8}
                    max={0.8}
                    step={0.1}
                    value={whatIf.xgAway}
                    onChange={(e) => setWhatIf({ xgAway: Number(e.target.value) })}
                    className="lab-range lab-range-violet"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      {homeTeam} · {isExpert ? "Δ Goals5" : "Nhịp ghi bàn"}
                    </span>
                    <span className="font-mono font-semibold text-positive-ink">
                      {whatIf.goalsHome > 0
                        ? `+${whatIf.goalsHome.toFixed(1)}`
                        : whatIf.goalsHome.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1.0}
                    max={1.0}
                    step={0.1}
                    value={whatIf.goalsHome}
                    onChange={(e) =>
                      setWhatIf({ goalsHome: Number(e.target.value) })
                    }
                    className="lab-range"
                  />
                </label>

                <label className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">
                      {awayTeam} · {isExpert ? "Δ Goals5" : "Nhịp ghi bàn"}
                    </span>
                    <span className="font-mono font-semibold text-info-ink">
                      {whatIf.goalsAway > 0
                        ? `+${whatIf.goalsAway.toFixed(1)}`
                        : whatIf.goalsAway.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1.0}
                    max={1.0}
                    step={0.1}
                    value={whatIf.goalsAway}
                    onChange={(e) =>
                      setWhatIf({ goalsAway: Number(e.target.value) })
                    }
                    className="lab-range lab-range-violet"
                  />
                </label>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* ================================================================= */}
      {/* VÙNG 5 — 4 Controlled <details> Accordions                        */}
      {/* ================================================================= */}
      <div className="space-y-3.5">
        {/* 5a — Ma trận tỷ số đầy đủ (7×7) */}
        <details
          open={openAccordions.matrix}
          onToggle={(e) => setAccordionOpen("matrix", e.currentTarget.open)}
          className="group rounded-xl border border-hairline bg-surface"
        >
          <summary className="flex min-h-[44px] md:min-h-[40px] flex-wrap items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none hover:bg-subtle/50 rounded-xl transition-colors">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <Grid3X3 size={15} className="text-positive-ink shrink-0" />
              <span>Ma trận tỷ số đầy đủ (7×7)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <span>{openAccordions.matrix ? "Thu gọn" : "Mở chi tiết"}</span>
              <ChevronDown
                size={15}
                className={cn(
                  "transition-transform duration-200",
                  openAccordions.matrix && "rotate-180",
                )}
              />
            </span>
          </summary>

          {openAccordions.matrix ? (
            <div className="border-t border-hairline p-4 sm:p-5 space-y-4">
              {query.isError ? (
                <ErrorBanner
                  message={(query.error as Error).message}
                  onRetry={() => query.refetch()}
                />
              ) : query.isLoading && !data ? (
                <LoadingSkeleton variant="predictor" />
              ) : data && briefing ? (
                <>
                  <RuledKpiStrip
                    items={[
                      {
                        label: "Trận có từ 3 bàn trở lên",
                        value: `${(data.derived_markets.over_2_5 * 100).toFixed(1)}%`,
                        sublabel: `Tổng bàn dự kiến ${(data.lam_home + data.lam_away).toFixed(2)}`,
                        tone: "emerald",
                        extra: (
                          <Badge tone={briefing.over25Badge.tone} size="sm">
                            {briefing.over25Badge.label}
                          </Badge>
                        ),
                      },
                      {
                        label: "Cả 2 đội cùng ghi bàn",
                        value: `${(data.derived_markets.btts * 100).toFixed(1)}%`,
                        sublabel: "Xác suất đôi bên cùng phá lưới",
                        tone: "violet",
                        extra: (
                          <Badge tone={briefing.bttsBadge.tone} size="sm">
                            {briefing.bttsBadge.label}
                          </Badge>
                        ),
                      },
                      {
                        label: `${data.home_club.short_code} giữ sạch lưới`,
                        value: `${(data.derived_markets.home_clean_sheet * 100).toFixed(1)}%`,
                        sublabel: "Cơ hội Clean Sheet chủ nhà",
                        tone: "emerald",
                        extra: (
                          <Badge tone={briefing.homeCsBadge.tone} size="sm">
                            {briefing.homeCsBadge.label}
                          </Badge>
                        ),
                      },
                      {
                        label: `${data.away_club.short_code} giữ sạch lưới`,
                        value: `${(data.derived_markets.away_clean_sheet * 100).toFixed(1)}%`,
                        sublabel: "Cơ hội Clean Sheet đội khách",
                        tone: "amber",
                        extra: (
                          <Badge tone={briefing.awayCsBadge.tone} size="sm">
                            {briefing.awayCsBadge.label}
                          </Badge>
                        ),
                      },
                    ]}
                  />

                  <ScoreMatrixHeatmap
                    matrix={data.score_matrix_7x7}
                    topScores={data.top_scores}
                    homeTeam={data.home_club.team_name}
                    awayTeam={data.away_club.team_name}
                    rho={data.rho}
                    theme={theme}
                    audienceMode={audienceMode}
                  />

                  {isExpert && data.models.length > 0 ? (
                    <div className="rounded-xl border border-hairline bg-subtle/60 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          Đối chiếu 3 mô hình suy luận (M3 / M4 / M7)
                        </span>
                        <TermHelp term="log_loss" />
                      </div>
                      <div className="space-y-1.5">
                        {data.models.map((m) => (
                          <div
                            key={m.model}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs py-1.5 border-b border-hairline/60 last:border-0"
                          >
                            <span className="font-medium text-ink-secondary">
                              {m.label}
                            </span>
                            <span className="font-mono tabular-nums text-ink whitespace-nowrap">
                              <span className="text-positive-ink">
                                {(m.p_home * 100).toFixed(1)}%
                              </span>
                              {" / "}
                              <span className="text-warning-ink">
                                {(m.p_draw * 100).toFixed(1)}%
                              </span>
                              {" / "}
                              <span className="text-info-ink">
                                {(m.p_away * 100).toFixed(1)}%
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
        </details>

        {/* 5b — So sánh hai đội (Phong độ · Cơ hội · Chiến thuật) */}
        <details
          open={openAccordions.comparison}
          onToggle={(e) => setAccordionOpen("comparison", e.currentTarget.open)}
          className="group rounded-xl border border-hairline bg-surface"
        >
          <summary className="flex min-h-[44px] md:min-h-[40px] flex-wrap items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none hover:bg-subtle/50 rounded-xl transition-colors">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <Sliders size={15} className="text-info-ink shrink-0" />
              <span>So sánh hai đội (Phong độ · Cơ hội · Chiến thuật)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <span>{openAccordions.comparison ? "Thu gọn" : "Mở chi tiết"}</span>
              <ChevronDown
                size={15}
                className={cn(
                  "transition-transform duration-200",
                  openAccordions.comparison && "rotate-180",
                )}
              />
            </span>
          </summary>

          {openAccordions.comparison ? (
            <div className="border-t border-hairline p-4 sm:p-5">
              {query.isError ? (
                <ErrorBanner
                  message={(query.error as Error).message}
                  onRetry={() => query.refetch()}
                />
              ) : query.isLoading && !data ? (
                <LoadingSkeleton variant="cards" rows={2} />
              ) : data ? (
                <TeamComparisonAccordion
                  homeTeam={data.home_club.team_name}
                  awayTeam={data.away_club.team_name}
                  homeShort={data.home_club.short_code}
                  awayShort={data.away_club.short_code}
                  features={data.feature_comparison}
                  h2h={data.h2h}
                  snapshotDate={data.snapshot_date}
                  predictionMode={data.prediction_mode}
                  tacticalData={tacticalQuery.data}
                  tacticalLoading={tacticalQuery.isLoading && !tacticalQuery.data}
                  prematchData={prematchQuery.data}
                  prematchLoading={prematchQuery.isLoading}
                  prematchError={
                    prematchQuery.isError ? (prematchQuery.error as Error) : null
                  }
                  onRetryPrematch={() => void prematchQuery.refetch()}
                  theme={theme}
                  audienceMode={audienceMode}
                />
              ) : null}
            </div>
          ) : null}
        </details>

        {/* 5c — Đội hình, Vắng mặt & Thể lực */}
        <details
          open={openAccordions.squad}
          onToggle={(e) => setAccordionOpen("squad", e.currentTarget.open)}
          className="group rounded-xl border border-hairline bg-surface"
        >
          <summary className="flex min-h-[44px] md:min-h-[40px] flex-wrap items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none hover:bg-subtle/50 rounded-xl transition-colors">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <Users size={15} className="text-positive-ink shrink-0" />
              <span>Đội hình, Vắng mặt &amp; Thể lực</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <span>{openAccordions.squad ? "Thu gọn" : "Mở chi tiết"}</span>
              <ChevronDown
                size={15}
                className={cn(
                  "transition-transform duration-200",
                  openAccordions.squad && "rotate-180",
                )}
              />
            </span>
          </summary>

          {openAccordions.squad ? (
            <div className="border-t border-hairline p-4 sm:p-5">
              {!matchTeamsConfirmed ? (
                <LoadingSkeleton variant="cards" rows={2} />
              ) : (
                <SquadFitnessAccordion
                  predictMode={predictMode}
                  isLatestSeason={isLatestSeason}
                  homeTeam={homeTeam}
                  awayTeam={awayTeam}
                  matchId={effectiveMatchIdForSquad}
                  prematchData={prematchQuery.data}
                  prematchLoading={prematchQuery.isLoading}
                  prematchError={
                    prematchQuery.isError ? (prematchQuery.error as Error) : null
                  }
                  onRetryPrematch={() => void prematchQuery.refetch()}
                  theme={theme}
                />
              )}
            </div>
          ) : null}
        </details>

        {/* 5d — Đối đầu & Diễn biến theo hiệp */}
        <details
          open={openAccordions.h2h}
          onToggle={(e) => setAccordionOpen("h2h", e.currentTarget.open)}
          className="group rounded-xl border border-hairline bg-surface"
        >
          <summary className="flex min-h-[44px] md:min-h-[40px] flex-wrap items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none hover:bg-subtle/50 rounded-xl transition-colors">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <Swords size={15} className="text-warning-ink shrink-0" />
              <span>Đối đầu &amp; Diễn biến theo hiệp</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
              <span>{openAccordions.h2h ? "Thu gọn" : "Mở chi tiết"}</span>
              <ChevronDown
                size={15}
                className={cn(
                  "transition-transform duration-200",
                  openAccordions.h2h && "rotate-180",
                )}
              />
            </span>
          </summary>

          {openAccordions.h2h ? (
            <div className="border-t border-hairline p-4 sm:p-5">
              <H2HTimelineAccordion
                homeTeam={data?.home_club.team_name ?? homeTeam}
                awayTeam={data?.away_club.team_name ?? awayTeam}
                homeShort={data?.home_club.short_code ?? homeTeam.slice(0, 3).toUpperCase()}
                h2h={data?.h2h}
                prematchData={prematchQuery.data}
                prematchLoading={prematchQuery.isLoading}
                prematchError={
                  prematchQuery.isError ? (prematchQuery.error as Error) : null
                }
                onRetryPrematch={() => void prematchQuery.refetch()}
                theme={theme}
              />
            </div>
          ) : null}
        </details>
      </div>

      {/* ================================================================= */}
      {/* VÙNG 6 — ActualPanel (ONLY in replay mode when actual exists)     */}
      {/* ================================================================= */}
      {predictMode === "replay" && prematchQuery.data?.actual ? (
        <ActualPanel
          data={prematchQuery.data}
          theme={theme}
          prediction={verifiedPrediction}
          isLoadingPrediction={predictionsQuery.isLoading}
        />
      ) : null}
    </div>
  );
}
