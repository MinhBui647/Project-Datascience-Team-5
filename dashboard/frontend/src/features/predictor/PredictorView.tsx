"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Copy,
  Flame,
  RotateCcw,
  Sliders,
  Sparkles,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { buildMatchBriefing } from "@/lib/briefing";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { TermHelp } from "@/components/ui/TermHelp";
import type { MetaResponse } from "@/types/forecast";
import { ScoreMatrixHeatmap } from "./ScoreMatrixHeatmap";
import { MatchupFeatureRadar } from "./MatchupFeatureRadar";
import { TacticalMatchupPanel } from "./TacticalMatchupPanel";
import { SystemPredictionCard } from "@/features/system/SystemPredictionCard";
import { LineupTacticsPanel } from "@/features/system/LineupTacticsPanel";

const FEATURED_PAIRS: ReadonlyArray<{ home: string; away: string }> = [
  { home: "Arsenal", away: "Manchester City" },
  { home: "Liverpool", away: "Chelsea" },
  { home: "Manchester United", away: "Tottenham" },
  { home: "Newcastle", away: "Aston Villa" },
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
  const season = useDashboardStore((s) => s.season);
  const rawHomeTeam = useDashboardStore((s) => s.homeTeam);
  const rawAwayTeam = useDashboardStore((s) => s.awayTeam);
  const inspectMatchId = useDashboardStore((s) => s.inspectMatchId);
  const returnContext = useDashboardStore((s) => s.returnContext);
  const whatIfOpen = useDashboardStore((s) => s.whatIfOpen);
  const whatIf = useDashboardStore((s) => s.whatIf);
  const setMatchup = useDashboardStore((s) => s.setMatchup);
  const swapMatchup = useDashboardStore((s) => s.swapMatchup);
  const setWhatIfOpen = useDashboardStore((s) => s.setWhatIfOpen);
  const setWhatIf = useDashboardStore((s) => s.setWhatIf);
  const resetWhatIf = useDashboardStore((s) => s.resetWhatIf);
  const goBackToReturnContext = useDashboardStore((s) => s.goBackToReturnContext);
  const inspectClubHistory = useDashboardStore((s) => s.inspectClubHistory);

  const isExpert = audienceMode === "expert";
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [selectedSystemMatch, setSelectedSystemMatch] = useState<{
    home: string;
    away: string;
    matchId: string;
  } | null>(null);

  const effectiveSeason = season || meta?.latest_season || "";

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

  const homeTeam = availableTeams.includes(rawHomeTeam)
    ? rawHomeTeam
    : (availableTeams[0] ?? "Arsenal");
  const awayTeam =
    availableTeams.includes(rawAwayTeam) && rawAwayTeam !== homeTeam
      ? rawAwayTeam
      : (availableTeams.find((t) => t !== homeTeam) ??
        availableTeams[1] ??
        "Manchester City");

  // Keep store/URL synchronized if switching seasons invalidates stored home/away teams
  useEffect(() => {
    if (!meta || availableTeams.length < 2) return;
    if (rawHomeTeam !== homeTeam || rawAwayTeam !== awayTeam) {
      setMatchup(homeTeam, awayTeam);
    }
  }, [meta, availableTeams.length, rawHomeTeam, rawAwayTeam, homeTeam, awayTeam, setMatchup]);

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

  const whatIfDirty =
    whatIf.eloHome !== 0 ||
    whatIf.eloAway !== 0 ||
    whatIf.xgHome !== 0 ||
    whatIf.xgAway !== 0 ||
    whatIf.goalsHome !== 0 ||
    whatIf.goalsAway !== 0;

  // Reset applies immediately; slider changes wait 120ms before requesting a prediction.
  const [delayedWhatIf, setDelayedWhatIf] = useState(whatIf);
  const debouncedWhatIf = whatIfDirty ? delayedWhatIf : whatIf;
  useEffect(() => {
    const timer = setTimeout(() => setDelayedWhatIf(whatIf), whatIfDirty ? 120 : 0);
    return () => clearTimeout(timer);
  }, [whatIf, whatIfDirty]);

  const canQuery =
    Boolean(meta) &&
    Boolean(effectiveSeason) &&
    homeTeam !== awayTeam &&
    Boolean(homeTeam && awayTeam);

  // Main prediction query (zero-jank keepPreviousData)
  const query = useQuery({
    queryKey: [
      "predict",
      homeTeam,
      awayTeam,
      effectiveSeason,
      inspectMatchId ?? null,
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
        match_id: inspectMatchId ?? undefined,
        elo_delta_home: debouncedWhatIf.eloHome,
        elo_delta_away: debouncedWhatIf.eloAway,
        xg_delta_home: debouncedWhatIf.xgHome,
        xg_delta_away: debouncedWhatIf.xgAway,
        goals_delta_home: debouncedWhatIf.goalsHome,
        goals_delta_away: debouncedWhatIf.goalsAway,
      }),
    placeholderData: keepPreviousData,
    enabled: canQuery,
  });

  // Baseline query (no deltas) to power Before -> After comparison bar when What-If is active
  const baseQuery = useQuery({
    queryKey: ["predict", homeTeam, awayTeam, effectiveSeason, inspectMatchId ?? null, 0, 0, 0, 0, 0, 0],
    queryFn: () =>
      forecastApi.predict({
        home_team: homeTeam,
        away_team: awayTeam,
        season: effectiveSeason || undefined,
        match_id: inspectMatchId ?? undefined,
        elo_delta_home: 0,
        elo_delta_away: 0,
        xg_delta_home: 0,
        xg_delta_away: 0,
        goals_delta_home: 0,
        goals_delta_away: 0,
      }),
    placeholderData: keepPreviousData,
    enabled: canQuery,
  });

  // Pre-match 7-axis tactical profile query
  const tacticalQuery = useQuery({
    queryKey: [
      "tactical-matchup",
      homeTeam,
      awayTeam,
      effectiveSeason,
      inspectMatchId ?? null,
    ],
    queryFn: () =>
      forecastApi.getTacticalMatchup({
        home_team: homeTeam,
        away_team: awayTeam,
        season: effectiveSeason || undefined,
        match_id: inspectMatchId ?? undefined,
      }),
    placeholderData: keepPreviousData,
    enabled: canQuery,
  });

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

  const syncTimeShort = lastSyncAt && lastSyncAt.length >= 16 ? lastSyncAt.slice(11, 16) : null;
  const syncTitle = [
    lastSyncAt ? `Kiểm tra trực tuyến lúc ${lastSyncAt}` : null,
    syncSource ? `Nguồn: ${syncSource}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const temporalBadge =
    data?.prediction_mode === "pre_match_replay" ? (
      <Badge tone="warning">
        Replay trước trận ({data.snapshot_date ?? "trước giờ bóng lăn"})
      </Badge>
    ) : (
      <span title={syncTitle || undefined}>
        <Badge tone="positive">
          <span className="h-1.5 w-1.5 rounded-full bg-positive-mark animate-pulse" aria-hidden />
          <span>
            Trực tuyến · Dữ liệu đến {data?.snapshot_date ?? meta?.latest_match_date ?? "—"}
            {syncTimeShort ? ` · Kiểm tra ${syncTimeShort}` : ""}
          </span>
        </Badge>
      </span>
    );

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

      {/* Featured Matchups + Selector Card */}
      <div className="dash-card">
        <div className="dash-card-header">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
            <Flame size={14} className="text-warning-ink" />
            <span>Trận cầu tâm điểm ({effectiveSeason || "..."}):</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {featuredCards.map((p) => {
              const isActive = p.home === homeTeam && p.away === awayTeam;
              return (
                <button
                  key={`${p.home}-${p.away}`}
                  type="button"
                  onClick={() => setMatchup(p.home, p.away)}
                  className={`inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    isActive
                      ? "border-positive-border bg-positive-bg text-ink font-semibold"
                      : "border-hairline bg-subtle text-ink-secondary hover:border-hairline-strong hover:text-ink"
                  }`}
                >
                  <ClubCrest teamName={p.home} size="xs" />
                  <span>{p.home}</span>
                  <span className="text-ink-muted">vs</span>
                  <ClubCrest teamName={p.away} size="xs" />
                  <span>{p.away}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="dash-card-body space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto] items-end gap-3">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-muted">Đội chủ nhà (Home)</span>
              <select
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
              <span className="font-medium text-ink-muted">Đội khách (Away)</span>
              <select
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

            <button
              type="button"
              onClick={() => setWhatIfOpen(!whatIfOpen)}
              aria-expanded={whatIfOpen}
              className={`inline-flex min-h-[44px] md:min-h-10 md:h-10 items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                whatIfOpen || whatIfDirty
                  ? "border-info-border bg-info-bg text-info-ink"
                  : "border-hairline bg-subtle text-ink-secondary hover:text-ink"
              }`}
            >
              <Sliders size={14} />
              <span>Giả lập kịch bản</span>
            </button>
          </div>

          {/* TV6: mở trang Phòng phân tích trước trận với cặp đội đang chọn */}
          <div className="flex justify-end">
            <Link
              href={`/phan-tich-truoc-tran?home=${encodeURIComponent(homeTeam)}&away=${encodeURIComponent(awayTeam)}`}
              className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-positive-border bg-positive-bg px-3 py-1.5 text-xs font-semibold text-positive-ink hover:brightness-110"
            >
              Phân tích sâu trước trận →
            </Link>
          </div>
        </div>

        {/* Thin non-intrusive background fetch progress bar */}
        <div className="lab-top-progress">
          {query.isFetching ? <div className="lab-top-progress-bar" /> : null}
        </div>
      </div>

      {/* Phòng giả lập Kịch bản (What-If Sandbox) độc lập */}
      {whatIfOpen || isExpert ? (
        <section
          aria-label="Phòng giả lập Kịch bản (What-If Sandbox)"
          className="dash-card border-info-border/70"
        >
          <div className="dash-card-header bg-info-bg/25">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Sliders size={15} className="text-info-ink shrink-0" />
                <h2 className="dash-card-title">
                  Phòng giả lập Kịch bản (What-If Sandbox)
                </h2>
                {whatIfDirty ? (
                  <Badge tone="warning" size="sm">
                    Đang áp dụng giả lập
                  </Badge>
                ) : null}
              </div>
              <p className="text-xs text-ink-secondary">
                {isExpert ? (
                  <>
                    Mô hình suy luận tương tác tại chỗ (<span className="font-mono">final_models.joblib</span>) · Mốc gốc:{" "}
                  </>
                ) : (
                  <>Bộ mô hình tương tác (giả lập kịch bản) · Mốc gốc: </>
                )}
                {baseline &&
                baseline.home_club.team_name === homeTeam &&
                baseline.away_club.team_name === awayTeam ? (
                  <strong className="font-mono tabular-nums text-ink">
                    {(baseline.primary_probs.p_home * 100).toFixed(1)}% /{" "}
                    {(baseline.primary_probs.p_draw * 100).toFixed(1)}% /{" "}
                    {(baseline.primary_probs.p_away * 100).toFixed(1)}%
                  </strong>
                ) : (
                  <span className="text-ink-muted">Đang tính mốc gốc...</span>
                )}
              </p>
              <p className="text-xs text-ink-muted max-w-[68ch] leading-relaxed">
                {isExpert
                  ? "Hai mô hình khác nguồn dữ liệu tức thời: bản 4a · M3 tổng hợp là kết quả chốt chính thức theo lịch của hệ thống; mô hình suy luận tương tác tại chỗ tính trực tiếp theo tham số giả lập What-If hiện tại nên có thể chênh ±1–3%."
                  : "Tính trực tiếp theo các thanh trượt giả lập bên dưới; có thể chênh ±1–3% so với nhận định chính theo lịch của hệ thống."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {whatIfDirty ? (
                <button
                  type="button"
                  onClick={resetWhatIf}
                  className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                >
                  <RotateCcw size={12} /> Đặt lại gốc
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setWhatIfOpen(!whatIfOpen)}
                aria-expanded={whatIfOpen}
                className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-info-border bg-surface px-2.5 py-1.5 text-xs font-semibold text-info-ink hover:bg-subtle cursor-pointer"
              >
                <Sliders size={12} />
                <span>{whatIfOpen ? "Thu gọn Sandbox" : "Mở thanh trượt giả lập"}</span>
              </button>
            </div>
          </div>

          <div className="dash-card-body space-y-3.5">
            {whatIfOpen ? (
              <div className="lab-fade-in space-y-3.5">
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
                    <RotateCcw size={12} /> Đặt lại gốc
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
                      onChange={(e) => setWhatIf({ goalsHome: Number(e.target.value) })}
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
                      onChange={(e) => setWhatIf({ goalsAway: Number(e.target.value) })}
                      className="lab-range lab-range-violet"
                    />
                  </label>
                </div>
              </div>
            ) : null}

            {/* Before -> After Live Comparison Strip inside Sandbox */}
            {data &&
            baseline &&
            baseline.home_club.team_name === data.home_club.team_name &&
            baseline.away_club.team_name === data.away_club.team_name &&
            baseline.season === data.season ? (
              <div className="rounded-lg border border-hairline bg-subtle/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-ink-secondary">
                  {whatIfDirty
                    ? "Trước → Sau (So với mốc gốc Sandbox):"
                    : "So sánh Trước → Sau (Chưa thay đổi mốc gốc):"}
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono tabular-nums">
                  {(
                    [
                      [
                        `${homeTeam} thắng`,
                        baseline.primary_probs.p_home * 100,
                        data.primary_probs.p_home * 100,
                        "%",
                        1,
                      ],
                      [
                        "Hòa",
                        baseline.primary_probs.p_draw * 100,
                        data.primary_probs.p_draw * 100,
                        "%",
                        1,
                      ],
                      [
                        `${awayTeam} thắng`,
                        baseline.primary_probs.p_away * 100,
                        data.primary_probs.p_away * 100,
                        "%",
                        1,
                      ],
                      [
                        "Tổng bàn dự kiến",
                        baseline.lam_home + baseline.lam_away,
                        data.lam_home + data.lam_away,
                        "",
                        2,
                      ],
                    ] as const
                  ).map(([lbl, before, after, unit, dec]) => {
                    const diff = after - before;
                    const threshold = unit === "%" ? 0.1 : 0.02;
                    return (
                      <span key={lbl} className="inline-flex items-center gap-1.5">
                        <span className="text-ink-muted">{lbl}:</span>
                        <span className="text-ink-secondary">
                          {before.toFixed(dec)}
                          {unit} →
                        </span>
                        <strong className="text-ink">
                          {after.toFixed(dec)}
                          {unit}
                        </strong>
                        <span
                          className={
                            diff > threshold
                              ? "text-positive-ink"
                              : diff < -threshold
                                ? "text-negative-ink"
                                : "text-ink-muted"
                          }
                        >
                          ({diff >= 0 ? "+" : ""}
                          {diff.toFixed(dec)}
                          {unit})
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Hệ thống dự đoán chính thức 4a & chọn nhanh trận sắp đá */}
      <SystemPredictionCard
        homeTeam={homeTeam}
        awayTeam={awayTeam}
        matrixTopScores={
          !whatIfDirty && data?.top_scores
            ? data.top_scores.map((s) => ({
                score: s.score,
                probability_pct: Number((s.probability * 100).toFixed(1)),
              }))
            : undefined
        }
        onSelectMatch={(h, a, mId) => {
          setMatchup(h, a);
          setSelectedSystemMatch(
            mId ? { home: h, away: a, matchId: mId } : null,
          );
        }}
      />

      {/* Only show skeleton on very first load when there is zero prior data */}
      {query.isLoading && !data ? <LoadingSkeleton variant="predictor" /> : null}
      {query.isError ? (
        <ErrorBanner
          message={(query.error as Error).message}
          onRetry={() => query.refetch()}
        />
      ) : null}

      {!query.isError && data && briefing ? (
        <>
          {/* Hero Prediction Stage: chỉ hiện ở Chuyên sâu hoặc khi mở Sandbox */}
          {isExpert || whatIfOpen ? (
            <div className="dash-card">
              <div className="dash-card-header bg-subtle/40">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-ink">
                    {isExpert
                      ? "Mô hình suy luận tương tác tại chỗ (dùng cho giả lập What-If)"
                      : "Bộ mô hình tương tác (giả lập kịch bản)"}
                  </span>
                  {whatIfOpen ? (
                    <Badge tone="info" size="sm">
                      Đang mở giả lập
                    </Badge>
                  ) : null}
                  {baseline &&
                  baseline.home_club.team_name === data.home_club.team_name &&
                  baseline.away_club.team_name === data.away_club.team_name ? (
                    <Badge tone="neutral" size="sm">
                      Mốc gốc:{" "}
                      {(baseline.primary_probs.p_home * 100).toFixed(1)}% /{" "}
                      {(baseline.primary_probs.p_draw * 100).toFixed(1)}% /{" "}
                      {(baseline.primary_probs.p_away * 100).toFixed(1)}%
                    </Badge>
                  ) : null}
                </div>
              </div>
              <div className="dash-card-body space-y-5">
              <p className="rounded-lg border border-info-border/50 bg-info-bg/20 px-3 py-2 text-xs text-ink-secondary max-w-[68ch] leading-relaxed">
                {isExpert
                  ? "Hai mô hình khác nguồn dữ liệu tức thời: bản 4a · M3 tổng hợp là kết quả chốt chính thức theo lịch của hệ thống; mô hình suy luận tương tác tại chỗ tính trực tiếp theo tham số giả lập What-If hiện tại nên có thể chênh ±1–3%."
                  : "Bộ mô hình tương tác tính trực tiếp theo tham số giả lập What-If hiện tại nên có thể chênh ±1–3% so với nhận định chính ở thẻ trên."}
              </p>
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-6">
                {/* Home Side */}
                <div className="flex items-center gap-4">
                  <ClubCrest
                    teamName={data.home_club.team_name}
                    shortCode={data.home_club.short_code}
                    logoSlug={data.home_club.logo_slug}
                    size="lg"
                  />
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-positive-ink">
                      Chủ nhà · Home
                    </div>
                    <Link
                      href={`/?tab=overview&sub=club_strength&club=${encodeURIComponent(data.home_club.team_name)}`}
                      onClick={() => inspectClubHistory(data.home_club.team_name)}
                      className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-0 items-center text-xl font-bold text-ink hover:text-positive-ink hover:underline"
                    >
                      {data.home_club.team_name}
                    </Link>
                    <div className="font-mono text-xs text-ink-muted mt-0.5">
                      {isExpert ? "λ kỳ vọng: " : "Số bàn dự kiến: "}
                      <strong className="text-ink">
                        <AnimatedNumber value={data.lam_home} decimals={2} />
                      </strong>{" "}
                      bàn
                    </div>
                  </div>
                </div>

                {/* Center Probability Readout */}
                <div className="text-center space-y-2 px-2 sm:px-4">
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Badge tone="info">{briefing.favoriteLabel}</Badge>
                    <Badge tone={briefing.riskBadge.tone}>
                      {briefing.riskBadge.label}
                    </Badge>
                    {data.what_if_active ? (
                      <Badge tone="warning">Kịch bản giả định</Badge>
                    ) : null}
                    {data.actual_match ? (
                      <Badge tone="positive">
                        Thực tế ({data.actual_match.date}): {data.actual_match.score} (
                        {data.actual_match.result})
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-baseline justify-center gap-5 sm:gap-7 font-mono">
                    <div>
                      <div className="text-3xl font-bold text-positive-ink tabular-nums">
                        <AnimatedNumber
                          value={data.primary_probs.p_home * 100}
                          decimals={1}
                          suffix="%"
                        />
                      </div>
                      <div className="text-xs text-ink-muted">Chủ thắng</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-warning-ink tabular-nums">
                        <AnimatedNumber
                          value={data.primary_probs.p_draw * 100}
                          decimals={1}
                          suffix="%"
                        />
                      </div>
                      <div className="text-xs text-ink-muted">Hòa</div>
                    </div>
                    <div>
                      <div className="text-3xl font-bold text-info-ink tabular-nums">
                        <AnimatedNumber
                          value={data.primary_probs.p_away * 100}
                          decimals={1}
                          suffix="%"
                        />
                      </div>
                      <div className="text-xs text-ink-muted">Khách thắng</div>
                    </div>
                  </div>
                </div>

                {/* Away Side */}
                <div className="flex items-center justify-start lg:justify-end gap-4">
                  <div className="lg:text-right order-2 lg:order-1">
                    <div className="text-xs font-semibold uppercase tracking-wider text-info-ink">
                      Đội khách · Away
                    </div>
                    <Link
                      href={`/?tab=overview&sub=club_strength&club=${encodeURIComponent(data.away_club.team_name)}`}
                      onClick={() => inspectClubHistory(data.away_club.team_name)}
                      className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-0 items-center text-xl font-bold text-ink hover:text-info-ink hover:underline"
                    >
                      {data.away_club.team_name}
                    </Link>
                    <div className="font-mono text-xs text-ink-muted mt-0.5">
                      {isExpert ? "λ kỳ vọng: " : "Số bàn dự kiến: "}
                      <strong className="text-ink">
                        <AnimatedNumber value={data.lam_away} decimals={2} />
                      </strong>{" "}
                      bàn
                    </div>
                  </div>
                  <ClubCrest
                    teamName={data.away_club.team_name}
                    shortCode={data.away_club.short_code}
                    logoSlug={data.away_club.logo_slug}
                    size="lg"
                    className="order-1 lg:order-2"
                  />
                </div>
              </div>

              {/* Stacked Probability Bar */}
              <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-subtle border border-hairline">
                <div
                  style={{ width: `${data.primary_probs.p_home * 100}%` }}
                  className="bg-positive-mark transition-all duration-300"
                />
                <div
                  style={{ width: `${data.primary_probs.p_draw * 100}%` }}
                  className="bg-warning-mark transition-all duration-300"
                />
                <div
                  style={{ width: `${data.primary_probs.p_away * 100}%` }}
                  className="bg-info-mark transition-all duration-300"
                />
              </div>

              {/* Plain-Vietnamese Verdict + 3 Reasons */}
              <div className="rounded-xl border border-hairline bg-subtle/50 p-4 space-y-3.5">
                <div className="flex items-start gap-2.5">
                  <Sparkles size={16} className="text-positive-ink shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Tóm tắt tự động từ xác suất
                    </div>
                    <p className="text-sm font-medium text-ink mt-0.5 leading-relaxed max-w-[68ch]">
                      {briefing.headline}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-hairline/70">
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    3 lý do chính đứng sau dự đoán
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    {briefing.reasons.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-hairline bg-surface px-3 py-2.5 text-xs"
                      >
                        <div className="font-semibold text-ink">{r.title}</div>
                        <div className="text-ink-muted mt-1 leading-relaxed max-w-[68ch]">
                          {r.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Derived Markets Ruled Strip (with integrated FPL badges) */}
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

              {/* 3-Model Comparison Strip (Open in Expert mode, collapsible disclosure in General mode) */}
              {(() => {
                const modelsList = (
                  <div className="space-y-1.5">
                    {data.models.map((m) => {
                      const friendlyName =
                        m.model === "M3"
                          ? "Mô hình thống kê chính (M3)"
                          : m.model === "M4"
                            ? "Suy từ phân phối tỷ số"
                            : "Kết hợp cân bằng";
                      return (
                        <div
                          key={m.model}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs py-1.5 border-b border-hairline/60 last:border-0"
                        >
                          <span className="font-medium text-ink-secondary">
                            {isExpert ? m.label : friendlyName}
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
                      );
                    })}
                  </div>
                );

                if (isExpert) {
                  return (
                    <div className="rounded-xl border border-hairline bg-subtle/60 p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                          Đối chiếu 3 mô hình suy luận (M3 / M4 / M7)
                        </span>
                        <TermHelp term="log_loss" />
                      </div>
                      {modelsList}
                    </div>
                  );
                }

                return (
                  <details className="group rounded-xl border border-hairline bg-subtle/60 px-3.5 py-2.5">
                    <summary className="flex min-h-[44px] md:min-h-[28px] items-center justify-between gap-2 text-xs font-semibold text-ink-secondary hover:text-ink cursor-pointer list-none">
                      <span>Xem đối chiếu 3 góc nhìn mô hình</span>
                      <ChevronDown
                        size={14}
                        className="text-ink-muted transition-transform group-open:rotate-180"
                      />
                    </summary>
                    <div className="mt-2.5 pt-2 border-t border-hairline/70">
                      {modelsList}
                    </div>
                  </details>
                );
              })()}
              </div>
            </div>
          ) : null}

          {/* Matrix & Feature/H2H Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ScoreMatrixHeatmap
              matrix={data.score_matrix_7x7}
              topScores={data.top_scores}
              homeTeam={data.home_club.team_name}
              awayTeam={data.away_club.team_name}
              rho={data.rho}
              theme={theme}
              audienceMode={audienceMode}
            />
            <MatchupFeatureRadar
              homeTeam={data.home_club.team_name}
              awayTeam={data.away_club.team_name}
              homeShort={data.home_club.short_code}
              awayShort={data.away_club.short_code}
              features={data.feature_comparison}
              h2h={data.h2h}
              theme={theme}
              audienceMode={audienceMode}
              snapshotDate={data.snapshot_date}
              predictionMode={data.prediction_mode}
            />
          </div>

          <TacticalMatchupPanel
            data={tacticalQuery.data}
            isLoading={tacticalQuery.isLoading && !tacticalQuery.data}
            theme={theme}
            audienceMode={audienceMode}
          />
        </>
      ) : null}

      {/* Đội hình dự kiến (4b) & Khuyến nghị chiến thuật (4c) */}
      <LineupTacticsPanel
        homeTeam={homeTeam}
        awayTeam={awayTeam}
        matchId={
          selectedSystemMatch &&
          selectedSystemMatch.home === homeTeam &&
          selectedSystemMatch.away === awayTeam
            ? selectedSystemMatch.matchId
            : inspectMatchId
        }
      />
    </div>
  );
}
