"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  Clock,
  HelpCircle,
  Info,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type {
  KeyFactorItem,
  SystemPairPredictionRow,
  SystemPredictionRow,
  TopScoreItem,
} from "@/types/system";

export interface SystemPredictionCardProps {
  homeTeam: string;
  awayTeam: string;
  matrixTopScores?: TopScoreItem[];
  onSelectMatch?: (home: string, away: string, matchId?: string) => void;
}

function normTeam(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

function isSameMatchup(
  aHome: string,
  aAway: string,
  bHome: string,
  bAway: string,
): boolean {
  return normTeam(aHome) === normTeam(bHome) && normTeam(aAway) === normTeam(bAway);
}

function resolveConclusionBadge(level: string | null): {
  label: string;
  tone: BadgeTone;
} | null {
  if (!level) return null;
  const norm = level.trim().toLowerCase();
  if (norm === "cao") {
    return { label: "Rất chắc", tone: "positive" };
  }
  if (norm === "vừa" || norm === "vua") {
    return { label: "Khá chắc", tone: "info" };
  }
  return { label: level, tone: "neutral" };
}

function isUncertainConclusion(
  conclusion: string | null | undefined,
  conclusionLevel: string | null | undefined,
): boolean {
  const normConclusion = (conclusion ?? "").trim().toLowerCase();
  const hasUncertainText =
    normConclusion.includes("khó đoán") || normConclusion.includes("cân bằng");
  const missingLevel = !conclusionLevel || conclusionLevel.trim().length === 0;
  return hasUncertainText || missingLevel;
}

function resolveResultStatus(
  predResult: string,
  homeTeam: string,
  awayTeam: string,
  isUncertain = false,
): { label: string; tone: BadgeTone } {
  if (isUncertain) {
    return { label: "Cân bằng · Chưa vượt trội", tone: "neutral" };
  }
  const code = predResult.trim().toUpperCase();
  if (code === "D") {
    return { label: "Dễ hòa", tone: "warning" };
  }
  if (code === "H") {
    return { label: `Nghiêng về ${homeTeam}`, tone: "positive" };
  }
  if (code === "A") {
    return { label: `Nghiêng về ${awayTeam}`, tone: "info" };
  }
  return { label: "Cân bằng", tone: "neutral" };
}

function formatDateVi(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

function resolveReadinessBadge(
  verdict: string | null | undefined,
  isExpert: boolean,
): { label: string; tone: BadgeTone } | null {
  if (!verdict) return null;
  const norm = verdict.trim().toUpperCase();
  if (norm === "PASS") {
    return {
      label: isExpert ? "Readiness: Đạt" : "Dữ liệu đã kiểm tra",
      tone: "positive",
    };
  }
  if (norm === "PASS_WITH_WARNINGS") {
    return {
      label: isExpert
        ? "Readiness: Dùng được (có lưu ý)"
        : "Dữ liệu đã kiểm tra · Có lưu ý",
      tone: "warning",
    };
  }
  return {
    label: isExpert ? "Readiness: Cần kiểm tra lại" : "Dữ liệu cần kiểm tra lại",
    tone: "negative",
  };
}

function ScoreHelpPopover() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <span ref={rootRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label="Giải thích tỷ số đơn lẻ dễ xảy ra nhất"
        aria-expanded={open}
        title="Ô tỷ số riêng lẻ có xác suất cao nhất từ mô hình bàn thắng; tỷ số đại diện đồng bộ theo kết quả Thắng/Hòa/Thua."
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="group inline-flex min-h-[44px] min-w-[44px] md:min-h-8 md:min-w-8 items-center justify-center rounded-full cursor-pointer transition-colors"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-muted group-hover:text-ink group-hover:bg-subtle transition-colors">
          <HelpCircle size={15} />
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Giải thích tỷ số đơn lẻ"
          className="absolute left-0 top-11 md:top-9 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-hairline-strong bg-elevated p-3 text-left text-xs shadow-lg"
        >
          <div className="font-semibold text-ink">Đơn lẻ dễ xảy ra nhất</div>
          <p className="mt-1 text-ink-secondary leading-relaxed">
            Là ô tỷ số riêng lẻ có xác suất cao nhất từ phân phối bàn thắng; tỷ số đại diện phía trên đồng bộ với nhóm kết quả Thắng/Hòa/Thua có tổng xác suất cao nhất.
          </p>
        </div>
      ) : null}
    </span>
  );
}

function FactorBar({
  factor,
  homeTeam,
  awayTeam,
  maxAbsImpact,
}: {
  factor: KeyFactorItem;
  homeTeam: string;
  awayTeam: string;
  maxAbsImpact: number;
}) {
  const favorsHome =
    factor.favor_team !== null &&
    normTeam(factor.favor_team) === normTeam(homeTeam);
  const favorsAway =
    factor.favor_team !== null &&
    normTeam(factor.favor_team) === normTeam(awayTeam);

  const absImpact =
    factor.impact_pct !== null && Number.isFinite(factor.impact_pct)
      ? Math.abs(factor.impact_pct)
      : 0;
  const barPct =
    maxAbsImpact > 0 && absImpact > 0
      ? Math.max(8, Math.min(100, Math.round((absImpact / maxAbsImpact) * 100)))
      : 0;

  const barColor = favorsHome
    ? "bg-positive-mark"
    : favorsAway
      ? "bg-info-mark"
      : "bg-neutral-mark";

  const badgeTone: BadgeTone = favorsHome
    ? "positive"
    : favorsAway
      ? "info"
      : "neutral";

  return (
    <div className="rounded-lg border border-hairline bg-subtle/60 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink">{factor.label}</span>
        <div className="flex items-center gap-1.5">
          {factor.impact_pct !== null && Number.isFinite(factor.impact_pct) ? (
            <span className="font-mono text-xs font-semibold tabular-nums text-ink-secondary">
              {factor.impact_pct > 0 ? `+${factor.impact_pct}` : factor.impact_pct}%
            </span>
          ) : null}
          {factor.favor_team ? (
            <Badge tone={badgeTone} size="sm">
              {factor.favor_team}
            </Badge>
          ) : null}
        </div>
      </div>
      {barPct > 0 ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface">
          <div
            className={cn("h-full rounded-full transition-all duration-300", barColor)}
            style={{ width: `${barPct}%` }}
          />
        </div>
      ) : null}
      <p className="mt-1.5 text-xs text-ink-secondary leading-relaxed">
        {factor.text}
      </p>
    </div>
  );
}

export function SystemPredictionCard({
  homeTeam,
  awayTeam,
  matrixTopScores,
  onSelectMatch,
}: SystemPredictionCardProps) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const inspectClubHistory = useDashboardStore((s) => s.inspectClubHistory);
  const isExpert = audienceMode === "expert";
  const [upcomingOpen, setUpcomingOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["system", "predictions", homeTeam, awayTeam],
    queryFn: () =>
      forecastApi.getSystemPredictions({ home: homeTeam, away: awayTeam }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const matchedUpcoming: SystemPredictionRow | null = useMemo(() => {
    if (!data?.upcoming?.length) return null;
    return (
      data.upcoming.find((m) =>
        isSameMatchup(m.home_team, m.away_team, homeTeam, awayTeam),
      ) ?? null
    );
  }, [data, homeTeam, awayTeam]);

  const active: SystemPredictionRow | SystemPairPredictionRow | null =
    matchedUpcoming ?? data?.pair ?? null;
  const isScheduled = matchedUpcoming !== null;
  const pairData = !isScheduled ? (data?.pair ?? null) : null;

  if (isLoading && !data) {
    return <LoadingSkeleton variant="cards" rows={2} />;
  }

  if (isError) {
    return (
      <ErrorBanner
        title="Không thể tải nhận định hệ thống (4a)"
        message={error instanceof Error ? error.message : "Lỗi kết nối máy chủ."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data?.available) {
    return (
      <EmptyState
        title="Chưa có dữ liệu dự đoán hệ thống"
        description="Mô-đun 4a chưa xuất dữ liệu predictions.csv hoặc pair_predictions.csv."
      />
    );
  }

  const pHomePct = active ? Math.round(active.p_home * 100) : 0;
  const pDrawPct = active ? Math.round(active.p_draw * 100) : 0;
  const pAwayPct = active ? Math.round(active.p_away * 100) : 0;

  const probTotal = Math.max(1, pHomePct + pDrawPct + pAwayPct);
  const barHomeWidth = (pHomePct / probTotal) * 100;
  const barDrawWidth = (pDrawPct / probTotal) * 100;
  const barAwayWidth = Math.max(0, 100 - barHomeWidth - barDrawWidth);

  const isUncertain = active
    ? isUncertainConclusion(active.conclusion, active.conclusion_level)
    : false;
  const conclusionBadge = active
    ? resolveConclusionBadge(active.conclusion_level)
    : null;
  const resultStatus = active
    ? resolveResultStatus(
        active.pred_result,
        active.home_team,
        active.away_team,
        isUncertain,
      )
    : null;

  const maxAbsImpact = active
    ? active.key_factors.reduce((max, item) => {
        const v =
          item.impact_pct !== null && Number.isFinite(item.impact_pct)
            ? Math.abs(item.impact_pct)
            : 0;
        return Math.max(max, v);
      }, 0)
    : 0;

  const effectiveDataAsOf = pairData?.data_as_of ?? data.data_as_of;
  const readinessBadge = resolveReadinessBadge(data.readiness_verdict, isExpert);
  const hasQualityWarning =
    active !== null &&
    (active.data_quality_flag !== "ok" || active.model_variant === "fallback");
  const effectiveTopScores =
    matrixTopScores && matrixTopScores.length > 0
      ? matrixTopScores
      : (active?.top_scores ?? []);
  const primarySingleScore = effectiveTopScores[0]?.score ?? active?.likeliest_score ?? "";
  const likeliestMatch = primarySingleScore
    ? effectiveTopScores.find((t) => t.score === primarySingleScore)
    : undefined;
  const otherTopScores = effectiveTopScores.filter(
    (t) => t.score !== primarySingleScore,
  );

  return (
    <section className="space-y-4">
      {/* Thanh chọn nhanh trận sắp đá (thu gọn mặc định để giữ khối xác suất & tỷ số trên fold) */}
      {data.upcoming.length > 0 ? (
        <div className="rounded-xl border border-hairline bg-surface px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setUpcomingOpen((v) => !v)}
              aria-expanded={upcomingOpen}
              className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-2 text-xs font-semibold text-ink hover:text-positive-ink cursor-pointer transition-colors"
            >
              <Calendar size={14} className="text-positive-ink shrink-0" />
              <span>
                {upcomingOpen
                  ? `Thu gọn danh sách ${data.upcoming.length} trận sắp đá`
                  : `Mở danh sách ${data.upcoming.length} trận sắp đá`}
              </span>
              <ChevronDown
                size={14}
                className={cn(
                  "text-ink-muted transition-transform duration-200",
                  upcomingOpen && "rotate-180",
                )}
              />
            </button>
            {effectiveDataAsOf ? (
              <span className="text-xs text-ink-muted tabular-nums">
                Dữ liệu tính đến: {formatDateVi(effectiveDataAsOf)}
              </span>
            ) : null}
          </div>

          {upcomingOpen ? (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {data.upcoming.map((match) => {
                const selected = isSameMatchup(
                  match.home_team,
                  match.away_team,
                  homeTeam,
                  awayTeam,
                );
                return (
                  <button
                    key={match.match_id || `${match.home_team}-${match.away_team}-${match.date}`}
                    type="button"
                    onClick={() =>
                      onSelectMatch?.(
                        match.home_team,
                        match.away_team,
                        match.match_id || undefined,
                      )
                    }
                    className={cn(
                      "group min-h-[44px] md:min-h-[28px] shrink-0 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer",
                      selected
                        ? "border-positive-border bg-positive-bg/70 text-ink"
                        : "border-hairline bg-subtle/60 text-ink-secondary hover:border-hairline-strong hover:bg-elevated",
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <ClubCrest teamName={match.home_team} size="xs" />
                      <span className="text-ink">{match.home_team}</span>
                      <span className="text-ink-muted">vs</span>
                      <span className="text-ink">{match.away_team}</span>
                      <ClubCrest teamName={match.away_team} size="xs" />
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        {formatDateVi(match.date)}
                        {match.kickoff_time ? ` · ${match.kickoff_time}` : ""}
                      </span>
                      {match.is_overdue ? (
                        <Badge tone="warning" size="sm">
                          Chờ kết quả
                        </Badge>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Khối nhận định cặp đấu */}
      {!active ? (
        <div className="rounded-xl border border-hairline bg-surface p-6">
          <EmptyState
            title={`Chưa có nhận định cho cặp ${homeTeam} vs ${awayTeam}`}
            description="Hãy chọn một trận đấu từ danh sách sắp đá hoặc đổi cặp đội để xem phân tích."
          />
        </div>
      ) : (
        <div className="rounded-xl border border-hairline bg-surface p-5 sm:p-6 space-y-5">
          {/* Cảnh báo chất lượng dữ liệu / fallback */}
          {hasQualityWarning ? (
            <div className="rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-xs text-warning-ink flex items-start gap-2.5">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {active.model_variant === "fallback"
                    ? isExpert
                      ? "Cảnh báo: Đang sử dụng mô hình dự phòng (fallback)"
                      : "Lưu ý: Đang sử dụng mô hình dự phòng cho cặp đấu này"
                    : isExpert
                      ? `Cảnh báo chất lượng dữ liệu (${active.data_quality_flag})`
                      : "Dữ liệu đã kiểm tra · Có lưu ý"}
                </div>
                {active.flag_detail ? (
                  <p className="opacity-90">{active.flag_detail}</p>
                ) : null}
                {isExpert &&
                active.data_quality_flag !== "ok" &&
                active.model_variant === "fallback" ? (
                  <p className="opacity-90">
                    Cờ dữ liệu: <span className="font-mono">{active.data_quality_flag}</span>
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Matchup Header + Hero Verdict */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <ClubCrest teamName={active.home_team} size="md" />
                  <div>
                    <div className="text-xs uppercase tracking-wider text-positive-ink font-semibold">
                      Đội nhà
                    </div>
                    <Link
                      href={`/?tab=overview&sub=club_strength&club=${encodeURIComponent(active.home_team)}`}
                      onClick={() => inspectClubHistory(active.home_team)}
                      className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-0 items-center text-sm font-bold text-ink hover:text-positive-ink hover:underline"
                    >
                      {active.home_team}
                    </Link>
                  </div>
                </div>
                <span className="text-xs font-mono uppercase text-ink-muted px-1">
                  vs
                </span>
                <div className="flex items-center gap-2">
                  <ClubCrest teamName={active.away_team} size="md" />
                  <div>
                    <div className="text-xs uppercase tracking-wider text-info-ink font-semibold">
                      Đội khách
                    </div>
                    <Link
                      href={`/?tab=overview&sub=club_strength&club=${encodeURIComponent(active.away_team)}`}
                      onClick={() => inspectClubHistory(active.away_team)}
                      className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-0 items-center text-sm font-bold text-ink hover:text-info-ink hover:underline"
                    >
                      {active.away_team}
                    </Link>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isScheduled && matchedUpcoming ? (
                  <>
                    <Badge tone="neutral">
                      <Calendar size={11} />
                      {formatDateVi(matchedUpcoming.date)}
                      {matchedUpcoming.kickoff_time
                        ? ` · ${matchedUpcoming.kickoff_time}`
                        : ""}
                    </Badge>
                    {matchedUpcoming.is_overdue ? (
                      <Badge tone="warning">Chờ kết quả</Badge>
                    ) : null}
                  </>
                ) : (
                  <Badge tone="info">
                    <Sparkles size={11} />
                    Dự đoán dựa trên phong độ hiện tại
                  </Badge>
                )}
                {effectiveDataAsOf ? (
                  <Badge tone="neutral">
                    Dữ liệu đến {formatDateVi(effectiveDataAsOf)}
                  </Badge>
                ) : null}
                {readinessBadge ? (
                  <Badge tone={readinessBadge.tone}>{readinessBadge.label}</Badge>
                ) : null}
              </div>
            </div>

            {/* Hero Verdict */}
            <div className="rounded-xl border border-hairline bg-subtle/50 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {isExpert ? "Dự báo chính thức (4a · M3 tổng hợp)" : "Nhận định chính từ hệ thống"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {conclusionBadge ? (
                    <Badge tone={conclusionBadge.tone}>
                      <ShieldCheck size={12} />
                      {conclusionBadge.label}
                    </Badge>
                  ) : null}
                  {resultStatus ? (
                    <Badge tone={resultStatus.tone}>{resultStatus.label}</Badge>
                  ) : null}
                  {(() => {
                    const confPct = Math.round(active.confidence * 100);
                    return (
                      <Badge tone="neutral">
                        Mức áp đảo kết quả cao nhất: {confPct}%
                        {confPct < 55 ? " (Chưa rõ nét)" : ""}
                      </Badge>
                    );
                  })()}
                </div>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                {active.conclusion}
              </h3>

              {isUncertain ? (
                <p className="mt-1.5 text-xs text-ink-secondary max-w-[68ch]">
                  {active.home_team} {pHomePct}% vs {active.away_team} {pAwayPct}% — chưa có kết quả vượt trội rõ rệt.
                </p>
              ) : null}

              {isExpert ? (
                <p className="mt-2 text-xs text-ink-muted max-w-[68ch] leading-relaxed">
                  Hai mô hình khác nguồn dữ liệu tức thời: bản 4a · M3 tổng hợp là kết quả chốt chính thức theo lịch của hệ thống; mô hình suy luận tương tác tại chỗ tính trực tiếp theo tham số giả lập What-If hiện tại nên có thể chênh ±1–3%.
                </p>
              ) : null}

              {!isScheduled ? (
                <p className="mt-1.5 text-xs text-ink-muted flex items-center gap-1.5 max-w-[68ch]">
                  <Info size={13} className="shrink-0" />
                  <span>
                    Cặp đấu ngoài lịch thi đấu gần nhất — Dự đoán dựa trên phong độ hiện tại
                    {pairData?.reference_date
                      ? ` (mốc tham chiếu ${formatDateVi(pairData.reference_date)})`
                      : ""}
                    .
                  </span>
                </p>
              ) : null}
            </div>
          </div>

          {/* Thanh 3 xác suất Thắng / Hòa / Thua (làm tròn số nguyên %) */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-secondary">
                Xác suất 3 kết quả (Chủ thắng / Hòa / Khách thắng)
              </span>
              {active.pred_result.trim().toUpperCase() === "D" ? (
                <Badge tone="warning" size="sm">
                  Trạng thái: Dễ hòa
                </Badge>
              ) : null}
            </div>

            <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-hairline bg-subtle">
              <div
                className="h-full bg-positive-mark transition-all duration-300"
                style={{ width: `${barHomeWidth}%` }}
                title={`${active.home_team} thắng: ${pHomePct}%`}
              />
              <div
                className="h-full bg-warning-mark transition-all duration-300"
                style={{ width: `${barDrawWidth}%` }}
                title={`Hòa: ${pDrawPct}%`}
              />
              <div
                className="h-full bg-info-mark transition-all duration-300"
                style={{ width: `${barAwayWidth}%` }}
                title={`${active.away_team} thắng: ${pAwayPct}%`}
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-positive-border/60 bg-positive-bg/40 px-3 py-2">
                <div className="text-xs text-ink-muted truncate">
                  {active.home_team} thắng (H)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-positive-ink">
                  {pHomePct}%
                </div>
              </div>

              <div className="rounded-lg border border-warning-border/60 bg-warning-bg/40 px-3 py-2 text-center">
                <div className="text-xs text-ink-muted flex items-center justify-center gap-1">
                  <span>Hòa (D)</span>
                  {active.pred_result.trim().toUpperCase() === "D" ? (
                    <span className="font-semibold text-warning-ink">· Dễ hòa</span>
                  ) : null}
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-warning-ink">
                  {pDrawPct}%
                </div>
              </div>

              <div className="rounded-lg border border-info-border/60 bg-info-bg/40 px-3 py-2 text-right">
                <div className="text-xs text-ink-muted truncate">
                  {active.away_team} thắng (A)
                </div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-info-ink">
                  {pAwayPct}%
                </div>
              </div>
            </div>
          </div>

          {/* Tỷ số dự đoán (Phổ thông: 1 tỷ số chính + dải chip phụ; Chuyên sâu: 2 ô đối chiếu) */}
          {isExpert ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Tỷ số đại diện kết quả */}
              <div className="rounded-xl border border-hairline bg-subtle/40 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Tỷ số đại diện kết quả ({active.pred_home_goals} - {active.pred_away_goals})
                    </span>
                    {resultStatus ? (
                      <Badge tone={resultStatus.tone} size="sm">
                        {resultStatus.label}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-3 flex items-baseline gap-3">
                    <span className="font-mono text-3xl font-bold tabular-nums text-ink">
                      {active.pred_home_goals} - {active.pred_away_goals}
                    </span>
                    <span className="text-xs text-ink-muted">
                      ({active.home_team} vs {active.away_team})
                    </span>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-ink-muted leading-relaxed max-w-[68ch]">
                  Tỷ số này được chọn đại diện cho nhóm kết quả Thắng/Hòa/Thua có xác suất cao nhất; khác với “Tỷ số đơn lẻ hay gặp nhất” bên cạnh (ô tỷ số đơn lẻ có xác suất cao nhất trong ma trận 7×7). Bàn thắng kỳ vọng:{" "}
                  <span className="font-mono text-ink-secondary tabular-nums">
                    {active.exp_home_goals.toFixed(2)} - {active.exp_away_goals.toFixed(2)}
                  </span>
                  .
                </p>
              </div>

              {/* Ô đơn lẻ cao nhất + top_scores */}
              <div className="rounded-xl border border-hairline bg-subtle/40 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Tỷ số đơn lẻ hay gặp nhất
                    </span>
                    <Badge tone="neutral" size="sm">
                      <Target size={12} />
                      Poisson top-1
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-baseline gap-3">
                    <span className="font-mono text-3xl font-bold tabular-nums text-ink">
                      {active.likeliest_score || "—"}
                    </span>
                    <span className="text-xs text-ink-muted">
                      Ô tỷ số riêng lẻ xác suất cao nhất
                    </span>
                  </div>
                </div>

                {active.top_scores.length > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-ink-muted mr-1">
                      Top tỷ số:
                    </span>
                    {active.top_scores.map((item: TopScoreItem, idx: number) => (
                      <span
                        key={`${item.score}-${idx}`}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums",
                          idx === 0
                            ? "border-info-border bg-info-bg text-info-ink font-semibold"
                            : "border-hairline bg-surface text-ink-secondary",
                        )}
                      >
                        {item.score} · {item.probability_pct.toFixed(1)}%
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* 1 tỷ số chính cỡ lớn duy nhất */}
              <div className="rounded-xl border border-hairline bg-subtle/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Tỷ số đại diện kết quả ({active.pred_home_goals} - {active.pred_away_goals})
                    </span>
                    {resultStatus ? (
                      <Badge tone={resultStatus.tone} size="sm">
                        {resultStatus.label}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-3xl sm:text-4xl font-bold tabular-nums text-ink">
                      {active.pred_home_goals} - {active.pred_away_goals}
                    </span>
                    <span className="text-xs text-ink-muted">
                      ({active.home_team} vs {active.away_team})
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed max-w-[68ch]">
                    Tỷ số này được chọn đại diện cho nhóm kết quả Thắng/Hòa/Thua có xác suất cao nhất; khác với “Tỷ số đơn lẻ hay gặp nhất” bên cạnh (ô tỷ số đơn lẻ có xác suất cao nhất trong ma trận 7×7).
                  </p>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed sm:max-w-xs sm:text-right shrink-0">
                  Bàn thắng kỳ vọng:{" "}
                  <span className="font-mono text-ink-secondary tabular-nums">
                    {active.exp_home_goals.toFixed(2)} - {active.exp_away_goals.toFixed(2)}
                  </span>
                  .
                </p>
              </div>

              {/* 1 dải chip phụ nhỏ cho likeliest_score + top_scores */}
              {primarySingleScore || effectiveTopScores.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-subtle/25 px-3 py-2">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted mr-1">
                    <Target size={12} className="text-info-ink shrink-0" />
                    <span>Đơn lẻ dễ xảy ra nhất</span>
                    <ScoreHelpPopover />
                  </span>
                  {primarySingleScore ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-info-border bg-info-bg px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-info-ink">
                      {primarySingleScore}
                      {likeliestMatch
                        ? ` · ${likeliestMatch.probability_pct.toFixed(1)}%`
                        : ""}
                    </span>
                  ) : null}
                  {otherTopScores.map((item: TopScoreItem, idx: number) => (
                    <span
                      key={`${item.score}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-2 py-0.5 font-mono text-xs tabular-nums text-ink-secondary"
                    >
                      {item.score} · {item.probability_pct.toFixed(1)}%
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {/* Ngữ cảnh cặp mô phỏng ngoài lịch (nếu có) */}
          {pairData ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-hairline bg-subtle/30 p-3 text-xs">
              <div>
                <div className="text-xs text-ink-muted">Elo hiện tại</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                  {pairData.home_elo !== null ? Math.round(pairData.home_elo) : "—"} vs{" "}
                  {pairData.away_elo !== null ? Math.round(pairData.away_elo) : "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-muted">Thứ hạng BXH</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                  #{pairData.home_position ?? "—"} vs #{pairData.away_position ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-muted">Phong độ 5 trận</div>
                <div className="mt-0.5 font-mono font-semibold text-ink">
                  {pairData.home_form ?? "—"} / {pairData.away_form ?? "—"}
                </div>
              </div>
              <div>
                <div className="text-xs text-ink-muted">Đối đầu gần nhất</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                  {pairData.h2h_matches > 0
                    ? `${pairData.h2h_matches} trận (${pairData.h2h_home_points ?? 0}đ nhà)`
                    : "Chưa đủ mẫu"}
                </div>
              </div>
            </div>
          ) : null}

          {/* Vì sao mô hình nghiêng về đội này? + Độ tin cậy lịch sử */}
          <div className="space-y-3 border-t border-hairline pt-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <TrendingUp size={14} className="text-positive-ink" />
              <span>Vì sao mô hình nghiêng về đội này?</span>
            </div>

            {active.key_factors.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {active.key_factors.map((factor, idx) => (
                  <FactorBar
                    key={`${factor.label}-${idx}`}
                    factor={factor}
                    homeTeam={active.home_team}
                    awayTeam={active.away_team}
                    maxAbsImpact={maxAbsImpact}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                Hai đội tương đối cân bằng trên các yếu tố đầu vào chính.
              </p>
            )}

            {/* Độ tin cậy lịch sử */}
            <div className="rounded-lg border border-hairline bg-subtle/50 px-4 py-3 text-xs text-ink-secondary flex items-start gap-2.5">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-positive-ink" />
              <div className="max-w-[68ch]">
                <span className="font-semibold text-ink">Độ tin cậy lịch sử: </span>
                {active.hist_n > 0 &&
                active.hist_fav_win_rate !== null &&
                active.hist_fav_not_lose_rate !== null ? (
                  <span>
                    Trong lịch sử{" "}
                    <strong className="font-mono tabular-nums text-ink">
                      {active.hist_n}
                    </strong>{" "}
                    trận cùng mức tự tin: đội được đánh giá cao hơn thắng{" "}
                    <strong className="font-mono tabular-nums text-positive-ink">
                      {Math.round(active.hist_fav_win_rate * 100)}%
                    </strong>
                    , không thua{" "}
                    <strong className="font-mono tabular-nums text-ink">
                      {Math.round(active.hist_fav_not_lose_rate * 100)}%
                    </strong>
                    .
                  </span>
                ) : (
                  <span>Chưa đủ dữ liệu đối chiếu lịch sử cho mức tự tin này.</span>
                )}
              </div>
            </div>

            {isExpert && data.features_sha256 ? (
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-ink-muted">
                <span>variant={active.model_variant}</span>
                <span>flag={active.data_quality_flag}</span>
                <span>sha256={data.features_sha256.slice(0, 12)}</span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
