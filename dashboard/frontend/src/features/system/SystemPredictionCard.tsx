"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  History,
  Info,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { buildMatchBriefing } from "@/lib/briefing";
import { cn } from "@/lib/cn";
import { formatDateVi, sanitizeAudienceText } from "@/lib/formatters";
import { useDashboardStore, type PredictMode } from "@/stores/useDashboardStore";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type { ModelProbRow, PredictResponse, PredictionRow } from "@/types/forecast";
import type {
  KeyFactorItem,
  SystemPairPredictionRow,
  SystemPredictionRow,
  SystemPredictionsResponse,
  TopScoreItem,
} from "@/types/system";
import type { Tv6PrematchResponse } from "@/types/tv6";

export interface SystemPredictionCardProps {
  homeTeam: string;
  awayTeam: string;
  predictMode?: PredictMode;
  isLatestSeason?: boolean;
  whatIfDirty?: boolean;
  whatIfOpen?: boolean;
  onResetWhatIf?: () => void;
  predictData?: PredictResponse;
  baselinePredictData?: PredictResponse;
  isPredictLoading?: boolean;
  isPredictError?: boolean;
  predictError?: Error | null;
  onRetryPredict?: () => void;
  systemData?: SystemPredictionsResponse;
  isSystemLoading?: boolean;
  isSystemError?: boolean;
  systemError?: Error | null;
  onRetrySystem?: () => void;
  verifiedPrediction?: PredictionRow | null;
  isLoadingVerifiedPrediction?: boolean;
  prematchData?: Tv6PrematchResponse;
  matrixTopScores?: TopScoreItem[];
}

export interface WhyPredictionCardProps {
  predictMode: PredictMode;
  isLatestSeason?: boolean;
  homeTeam: string;
  awayTeam: string;
  whatIfDirty: boolean;
  predictData?: PredictResponse;
  systemData?: SystemPredictionsResponse;
  prematchData?: Tv6PrematchResponse;
  prematchLoading?: boolean;
}

function normTeam(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

export function isSameMatchup(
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

export function derivePredictedResult(probs: ModelProbRow): "H" | "D" | "A" {
  const code = (probs.predicted_result ?? "").trim().toUpperCase();
  if (code === "H" || code === "D" || code === "A") {
    return code;
  }
  if (probs.p_draw >= probs.p_home && probs.p_draw >= probs.p_away) return "D";
  return probs.p_home >= probs.p_away ? "H" : "A";
}

export function deriveConsistentScore(
  matrix: number[][] | undefined,
  predResult: "H" | "D" | "A",
): [number, number] {
  if (matrix && matrix.length > 0) {
    let bestH = predResult === "H" ? 1 : predResult === "A" ? 0 : 1;
    let bestA = predResult === "H" ? 0 : predResult === "A" ? 1 : 1;
    let bestProb = -1;
    for (let h = 0; h < matrix.length; h++) {
      const row = matrix[h] ?? [];
      for (let a = 0; a < row.length; a++) {
        const matches =
          predResult === "H" ? h > a : predResult === "A" ? h < a : h === a;
        if (!matches) continue;
        const p = row[a] ?? 0;
        if (p > bestProb) {
          bestProb = p;
          bestH = h;
          bestA = a;
        }
      }
    }
    if (bestProb >= 0) {
      return [bestH, bestA];
    }
  }
  if (predResult === "H") return [1, 0];
  if (predResult === "A") return [0, 1];
  return [1, 1];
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
  isExpert,
}: {
  factor: KeyFactorItem;
  homeTeam: string;
  awayTeam: string;
  maxAbsImpact: number;
  isExpert: boolean;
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
        <span className="text-xs font-semibold text-ink">
          {sanitizeAudienceText(factor.label, isExpert)}
        </span>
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
        {sanitizeAudienceText(factor.text, isExpert)}
      </p>
    </div>
  );
}

function ProbabilityStrip({
  homeTeam,
  awayTeam,
  pHomePct,
  pDrawPct,
  pAwayPct,
  predResult,
}: {
  homeTeam: string;
  awayTeam: string;
  pHomePct: number;
  pDrawPct: number;
  pAwayPct: number;
  predResult: string;
}) {
  const probTotal = Math.max(1, pHomePct + pDrawPct + pAwayPct);
  const barHomeWidth = (pHomePct / probTotal) * 100;
  const barDrawWidth = (pDrawPct / probTotal) * 100;
  const barAwayWidth = Math.max(0, 100 - barHomeWidth - barDrawWidth);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink-secondary">
          Xác suất 3 kết quả (Chủ thắng / Hòa / Khách thắng)
        </span>
        {predResult.trim().toUpperCase() === "D" ? (
          <Badge tone="warning" size="sm">
            Trạng thái: Dễ hòa
          </Badge>
        ) : null}
      </div>

      <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-hairline bg-subtle">
        <div
          className="h-full bg-positive-mark transition-all duration-300"
          style={{ width: `${barHomeWidth}%` }}
          title={`${homeTeam} thắng: ${pHomePct}%`}
        />
        <div
          className="h-full bg-warning-mark transition-all duration-300"
          style={{ width: `${barDrawWidth}%` }}
          title={`Hòa: ${pDrawPct}%`}
        />
        <div
          className="h-full bg-info-mark transition-all duration-300"
          style={{ width: `${barAwayWidth}%` }}
          title={`${awayTeam} thắng: ${pAwayPct}%`}
        />
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-lg border border-positive-border/60 bg-positive-bg/40 px-3 py-2">
          <div className="text-xs text-ink-muted truncate">
            {homeTeam} thắng (H)
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-positive-ink">
            {pHomePct}%
          </div>
        </div>

        <div className="rounded-lg border border-warning-border/60 bg-warning-bg/40 px-3 py-2 text-center">
          <div className="text-xs text-ink-muted flex items-center justify-center gap-1">
            <span>Hòa (D)</span>
            {predResult.trim().toUpperCase() === "D" ? (
              <span className="font-semibold text-warning-ink">· Dễ hòa</span>
            ) : null}
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-warning-ink">
            {pDrawPct}%
          </div>
        </div>

        <div className="rounded-lg border border-info-border/60 bg-info-bg/40 px-3 py-2 text-right">
          <div className="text-xs text-ink-muted truncate">
            {awayTeam} thắng (A)
          </div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-info-ink">
            {pAwayPct}%
          </div>
        </div>
      </div>
    </div>
  );
}

function ScorelinesGrid({
  homeTeam,
  awayTeam,
  predHomeGoals,
  predAwayGoals,
  expHomeGoals,
  expAwayGoals,
  likeliestScore,
  topScores,
  resultStatus,
  isExpert,
  rho,
}: {
  homeTeam: string;
  awayTeam: string;
  predHomeGoals: number;
  predAwayGoals: number;
  expHomeGoals: number;
  expAwayGoals: number;
  likeliestScore: string;
  topScores: TopScoreItem[];
  resultStatus: { label: string; tone: BadgeTone } | null;
  isExpert: boolean;
  rho?: number;
}) {
  const top3 = topScores.slice(0, 3);
  const primarySingleScore = top3[0]?.score ?? likeliestScore ?? "";
  const likeliestMatch = primarySingleScore
    ? top3.find((t) => t.score === primarySingleScore)
    : undefined;
  const otherTopScores = top3.filter((t) => t.score !== primarySingleScore);

  if (isExpert) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-hairline bg-subtle/40 p-4 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Tỷ số đại diện kết quả ({predHomeGoals} - {predAwayGoals})
              </span>
              {resultStatus ? (
                <Badge tone={resultStatus.tone} size="sm">
                  {resultStatus.label}
                </Badge>
              ) : null}
            </div>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tabular-nums text-ink">
                {predHomeGoals} - {predAwayGoals}
              </span>
              <span className="text-xs text-ink-muted">
                ({homeTeam} vs {awayTeam})
              </span>
            </div>
          </div>
          <p className="mt-2.5 text-xs text-ink-muted leading-relaxed max-w-[68ch]">
            Tỷ số này được chọn đại diện cho nhóm kết quả Thắng/Hòa/Thua có xác suất cao nhất; khác với “Tỷ số đơn lẻ hay gặp nhất” bên cạnh. Bàn thắng kỳ vọng (λ):{" "}
            <span className="font-mono text-ink-secondary tabular-nums">
              {expHomeGoals.toFixed(2)} - {expAwayGoals.toFixed(2)}
            </span>
            {rho !== undefined ? (
              <>
                {" · "}
                <span className="font-mono text-ink-secondary tabular-nums">
                  ρ = {rho.toFixed(4)}
                </span>
              </>
            ) : null}
            .
          </p>
        </div>

        <div className="rounded-xl border border-hairline bg-subtle/40 p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <span>Đơn lẻ dễ xảy ra nhất</span>
                <ScoreHelpPopover />
              </span>
              <Badge tone="neutral" size="sm">
                <Target size={12} />
                Poisson top-1
              </Badge>
            </div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold tabular-nums text-ink">
                {primarySingleScore || "—"}
              </span>
              {likeliestMatch ? (
                <span className="font-mono text-sm font-semibold tabular-nums text-info-ink">
                  {likeliestMatch.probability_pct.toFixed(1)}%
                </span>
              ) : null}
              <span className="text-xs text-ink-muted">
                Ô tỷ số riêng lẻ xác suất cao nhất
              </span>
            </div>
          </div>

          {top3.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-ink-muted mr-1">Top 3 tỷ số:</span>
              {top3.map((item, idx) => (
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
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-hairline bg-subtle/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Tỷ số đại diện kết quả ({predHomeGoals} - {predAwayGoals})
            </span>
            {resultStatus ? (
              <Badge tone={resultStatus.tone} size="sm">
                {resultStatus.label}
              </Badge>
            ) : null}
          </div>
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-3xl sm:text-4xl font-bold tabular-nums text-ink">
              {predHomeGoals} - {predAwayGoals}
            </span>
            <span className="text-xs text-ink-muted">
              ({homeTeam} vs {awayTeam})
            </span>
          </div>
          <p className="text-xs text-ink-muted leading-relaxed max-w-[68ch]">
            Tỷ số đại diện cho nhóm kết quả Thắng/Hòa/Thua có xác suất cao nhất; dải bên dưới là Top 3 ô tỷ số đơn lẻ hay gặp nhất.
          </p>
        </div>
        <p className="text-xs text-ink-muted leading-relaxed sm:max-w-xs sm:text-right shrink-0">
          Bàn thắng kỳ vọng:{" "}
          <span className="font-mono text-ink-secondary tabular-nums">
            {expHomeGoals.toFixed(2)} - {expAwayGoals.toFixed(2)}
          </span>
          .
        </p>
      </div>

      {primarySingleScore || top3.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-subtle/25 px-3 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted mr-1">
            <Target size={12} className="text-info-ink shrink-0" />
            <span>Đơn lẻ dễ xảy ra nhất</span>
            <ScoreHelpPopover />
          </span>
          {primarySingleScore ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-info-border bg-info-bg px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-info-ink">
              {primarySingleScore}
              {likeliestMatch ? ` · ${likeliestMatch.probability_pct.toFixed(1)}%` : ""}
            </span>
          ) : null}
          {otherTopScores.map((item, idx) => (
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
  );
}

function MatchupTeamsHeader({
  homeTeam,
  awayTeam,
  onInspectClub,
  rightSlot,
}: {
  homeTeam: string;
  awayTeam: string;
  onInspectClub: (team: string) => void;
  rightSlot: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <ClubCrest teamName={homeTeam} size="md" />
          <div>
            <div className="text-xs uppercase tracking-wider text-positive-ink font-semibold">
              Đội nhà
            </div>
            <Link
              href={`/?tab=overview&club=${encodeURIComponent(homeTeam)}`}
              onClick={(e) => {
                e.preventDefault();
                onInspectClub(homeTeam);
              }}
              className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-0 items-center text-sm font-bold text-ink hover:text-positive-ink hover:underline"
            >
              {homeTeam}
            </Link>
          </div>
        </div>
        <span className="text-xs font-mono uppercase text-ink-muted px-1">vs</span>
        <div className="flex items-center gap-2">
          <ClubCrest teamName={awayTeam} size="md" />
          <div>
            <div className="text-xs uppercase tracking-wider text-info-ink font-semibold">
              Đội khách
            </div>
            <Link
              href={`/?tab=overview&club=${encodeURIComponent(awayTeam)}`}
              onClick={(e) => {
                e.preventDefault();
                onInspectClub(awayTeam);
              }}
              className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-0 items-center text-sm font-bold text-ink hover:text-info-ink hover:underline"
            >
              {awayTeam}
            </Link>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>
    </div>
  );
}

export function SystemPredictionCard({
  homeTeam,
  awayTeam,
  predictMode = "upcoming",
  isLatestSeason = true,
  whatIfDirty = false,
  whatIfOpen = false,
  onResetWhatIf,
  predictData: suppliedPredictData,
  baselinePredictData,
  isPredictLoading = false,
  isPredictError = false,
  predictError,
  onRetryPredict,
  systemData: externalSystemData,
  isSystemLoading: externalSystemLoading,
  isSystemError: externalSystemError,
  systemError: externalSystemErrObj,
  onRetrySystem,
  verifiedPrediction: suppliedVerifiedPrediction,
  isLoadingVerifiedPrediction = false,
  prematchData: suppliedPrematchData,
  matrixTopScores,
}: SystemPredictionCardProps) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const inspectClubHistory = useDashboardStore((s) => s.inspectClubHistory);
  const inspectMatchId = useDashboardStore((s) => s.inspectMatchId);
  const isExpert = audienceMode === "expert";

  // Each source must describe the selected fixture before it can enter the Hero.
  const predictData = suppliedPredictData &&
    isSameMatchup(suppliedPredictData.home_club.team_name, suppliedPredictData.away_club.team_name, homeTeam, awayTeam) &&
    (predictMode !== "replay" || !inspectMatchId || suppliedPredictData.actual_match?.match_id === inspectMatchId)
      ? suppliedPredictData : undefined;
  const prematchData = suppliedPrematchData &&
    isSameMatchup(suppliedPrematchData.match.home_team, suppliedPrematchData.match.away_team, homeTeam, awayTeam) &&
    (!inspectMatchId || suppliedPrematchData.match.match_id === inspectMatchId)
      ? suppliedPrematchData : undefined;
  const verifiedPrediction = suppliedVerifiedPrediction &&
    isSameMatchup(suppliedVerifiedPrediction.home_team, suppliedVerifiedPrediction.away_team, homeTeam, awayTeam) &&
    (!inspectMatchId || suppliedVerifiedPrediction.match_id === inspectMatchId)
      ? suppliedVerifiedPrediction : null;

  const internalSystemQuery = useQuery({
    queryKey: ["system", "predictions", homeTeam, awayTeam],
    queryFn: () =>
      forecastApi.getSystemPredictions({ home: homeTeam, away: awayTeam }),
    staleTime: 60_000,
    enabled:
      predictMode === "upcoming" &&
      isLatestSeason &&
      Boolean(homeTeam && awayTeam) &&
      homeTeam !== awayTeam &&
      externalSystemData === undefined && externalSystemLoading === undefined,
  });

  const data = externalSystemData ?? internalSystemQuery.data;
  const isLoading = externalSystemLoading ?? internalSystemQuery.isLoading;
  const isError = externalSystemError ?? internalSystemQuery.isError;
  const error = externalSystemErrObj ?? internalSystemQuery.error;
  const refetch = onRetrySystem ?? (() => void internalSystemQuery.refetch());

  const matchedUpcoming: SystemPredictionRow | null = useMemo(() => {
    if (!data?.upcoming?.length) return null;
    return (
      data.upcoming.find((m) =>
        isSameMatchup(m.home_team, m.away_team, homeTeam, awayTeam),
      ) ?? null
    );
  }, [data, homeTeam, awayTeam]);

  if ((predictMode === "replay" || whatIfDirty || !isLatestSeason) && isPredictError) {
    return (
      <ErrorBanner
        title="Không thể tải dự đoán trận đấu"
        message={predictError?.message ?? "Lỗi kết nối máy chủ."}
        onRetry={onRetryPredict}
      />
    );
  }

  // =========================================================================
  // CASE C: REPLAY MODE (NEVER calls/displays 4a)
  // =========================================================================
  if (predictMode === "replay") {
    const replayHome =
      prematchData?.match.home_team ??
      verifiedPrediction?.home_team ??
      predictData?.home_club.team_name ??
      homeTeam;
    const replayAway =
      prematchData?.match.away_team ??
      verifiedPrediction?.away_team ??
      predictData?.away_club.team_name ??
      awayTeam;

    if (
      !verifiedPrediction &&
      !predictData &&
      (isLoadingVerifiedPrediction || isPredictLoading)
    ) {
      return <LoadingSkeleton variant="cards" rows={2} />;
    }

    const actualScore =
      prematchData?.actual?.score ??
      predictData?.actual_match?.score ??
      verifiedPrediction?.true_score ??
      "—";
    const actualResult =
      prematchData?.actual?.result ??
      predictData?.actual_match?.result ??
      verifiedPrediction?.true_result ??
      null;
    const matchDate =
      prematchData?.match.date ??
      verifiedPrediction?.date ??
      predictData?.actual_match?.date ??
      null;
    const matchSeason =
      prematchData?.match.season ??
      verifiedPrediction?.season ??
      predictData?.season ??
      null;

    // Derive pre-match numbers from PredictionRow OR fallback to predictData snapshot
    let pHome = 0;
    let pDraw = 0;
    let pAway = 0;
    let predResult: "H" | "D" | "A" = "H";
    let predScoreConsistent = "—";
    let expHomeGoals = 0;
    let expAwayGoals = 0;
    let likeliestScore = "";
    let isCorrect: boolean | null = null;
    let isUpset = false;
    let hasPrediction = false;

    if (verifiedPrediction) {
      hasPrediction = true;
      pHome = verifiedPrediction.p_home;
      pDraw = verifiedPrediction.p_draw;
      pAway = verifiedPrediction.p_away;
      const code = verifiedPrediction.pred_result.trim().toUpperCase();
      predResult = code === "D" ? "D" : code === "A" ? "A" : "H";
      predScoreConsistent = verifiedPrediction.pred_score_consistent;
      expHomeGoals = verifiedPrediction.exp_home_goals;
      expAwayGoals = verifiedPrediction.exp_away_goals;
      likeliestScore = verifiedPrediction.likeliest_score;
      isCorrect = verifiedPrediction.correct;
      isUpset = verifiedPrediction.upset;
    } else if (predictData) {
      hasPrediction = true;
      pHome = predictData.primary_probs.p_home;
      pDraw = predictData.primary_probs.p_draw;
      pAway = predictData.primary_probs.p_away;
      predResult = derivePredictedResult(predictData.primary_probs);
      const [rh, ra] = deriveConsistentScore(
        predictData.score_matrix_7x7,
        predResult,
      );
      predScoreConsistent = `${rh}-${ra}`;
      expHomeGoals = predictData.lam_home;
      expAwayGoals = predictData.lam_away;
      likeliestScore = predictData.top_scores[0]?.score ?? predScoreConsistent;
      if (actualResult) {
        isCorrect = predResult === actualResult.trim().toUpperCase();
        isUpset = !isCorrect && Math.max(pHome, pDraw, pAway) >= 0.5;
      }
    }

    if (!hasPrediction) {
      return (
        <div className="rounded-xl border border-hairline bg-surface p-6">
          <EmptyState
            title={`Chưa có dữ liệu đối chiếu cho ${replayHome} vs ${replayAway}`}
            description="Hãy chọn một trận đã đá khác từ danh sách ở trên để xem dự báo trước trận và kết quả thực tế."
          />
        </div>
      );
    }

    const pHomePct = Math.round(pHome * 100);
    const pDrawPct = Math.round(pDraw * 100);
    const pAwayPct = Math.round(pAway * 100);
    const confPct = Math.round(Math.max(pHome, pDraw, pAway) * 100);
    const top3Scores: TopScoreItem[] = predictData?.top_scores
      ? predictData.top_scores.slice(0, 3).map((s) => ({
          score: s.score,
          probability_pct: Number((s.probability * 100).toFixed(1)),
        }))
      : [];

    return (
      <section className="rounded-xl border border-info-border/70 bg-surface p-5 sm:p-6 space-y-5">
        <MatchupTeamsHeader
          homeTeam={replayHome}
          awayTeam={replayAway}
          onInspectClub={inspectClubHistory}
          rightSlot={
            <>
              <Badge tone="info">
                <History size={12} />
                Xem lại trận đã đá
              </Badge>
              {matchDate ? (
                <Badge tone="neutral">
                  <Calendar size={12} />
                  {formatDateVi(matchDate)}
                </Badge>
              ) : null}
              {matchSeason ? (
                <Badge tone="neutral">Mùa {matchSeason}</Badge>
              ) : null}
              {isCorrect !== null ? (
                <Badge tone={isCorrect ? "positive" : isUpset ? "warning" : "negative"}>
                  {isCorrect
                    ? "Dự đoán đúng kết quả"
                    : isUpset
                      ? "Kết quả bất ngờ (Big Upset)"
                      : "Dự đoán lệch kết quả"}
                </Badge>
              ) : null}
            </>
          }
        />

        {/* Replay Verdict Header */}
        <div className="rounded-xl border border-hairline bg-subtle/50 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {verifiedPrediction
                ? "Đối chiếu dự báo trước giờ bóng lăn vs Kết quả thực tế"
                : "Đối chiếu snapshot trước trận vs Kết quả thực tế"}
            </span>
            <Badge tone="neutral">
              Mức áp đảo kết quả cao nhất: {confPct}%
              {confPct < 55 ? " (Chưa rõ nét)" : ""}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-lg border border-hairline bg-surface px-4 py-3">
              <div className="text-xs text-ink-muted">
                Xác suất trước trận ({replayHome} / Hòa / {replayAway})
              </div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">
                {pHomePct}% / {pDrawPct}% / {pAwayPct}%
              </div>
            </div>

            <div className="rounded-lg border border-hairline bg-surface px-4 py-3">
              <div className="text-xs text-ink-muted">Tỷ số dự đoán</div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-bold tabular-nums text-info-ink">
                  {predScoreConsistent}
                </span>
                <span className="text-xs text-ink-muted font-mono tabular-nums">
                  ({isExpert ? "λ" : "xG"} {expHomeGoals.toFixed(2)}–{expAwayGoals.toFixed(2)})
                </span>
              </div>
            </div>

            <div className="rounded-lg border border-positive-border/60 bg-positive-bg/30 px-4 py-3">
              <div className="text-xs text-ink-muted">Tỷ số thực tế</div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-2xl font-bold tabular-nums text-ink">
                  {actualScore}
                </span>
                {prematchData?.actual?.halftime ? (
                  <span className="text-xs text-ink-muted">
                    (Hiệp 1: {prematchData.actual.halftime})
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <ProbabilityStrip
          homeTeam={replayHome}
          awayTeam={replayAway}
          pHomePct={pHomePct}
          pDrawPct={pDrawPct}
          pAwayPct={pAwayPct}
          predResult={predResult}
        />

        {(likeliestScore || top3Scores.length > 0) ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-subtle/25 px-3 py-2">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted mr-1">
              <Target size={12} className="text-info-ink shrink-0" />
              <span>Đơn lẻ dễ xảy ra nhất</span>
              <ScoreHelpPopover />
            </span>
            {likeliestScore ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-info-border bg-info-bg px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-info-ink">
                {likeliestScore}
              </span>
            ) : null}
            {top3Scores
              .filter((t) => t.score !== likeliestScore)
              .map((item, idx) => (
                <span
                  key={`${item.score}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-2 py-0.5 font-mono text-xs tabular-nums text-ink-secondary"
                >
                  {item.score} · {item.probability_pct.toFixed(1)}%
                </span>
              ))}
          </div>
        ) : null}
      </section>
    );
  }

  // =========================================================================
  // CASE B: UPCOMING + (WHAT-IF DIRTY OR HISTORICAL SEASON) (Uses forecastApi.predict inside same Hero)
  // =========================================================================
  if (whatIfDirty || !isLatestSeason) {
    if (!predictData && isPredictLoading) {
      return <LoadingSkeleton variant="cards" rows={2} />;
    }
    if (predictData) {
      const predResult = derivePredictedResult(predictData.primary_probs);
      const [repH, repA] = deriveConsistentScore(
        predictData.score_matrix_7x7,
        predResult,
      );
      const confidence = Math.max(
        predictData.primary_probs.p_home,
        predictData.primary_probs.p_draw,
        predictData.primary_probs.p_away,
      );
      const confPct = Math.round(confidence * 100);
      const pHomePct = Math.round(predictData.primary_probs.p_home * 100);
      const pDrawPct = Math.round(predictData.primary_probs.p_draw * 100);
      const pAwayPct = Math.round(predictData.primary_probs.p_away * 100);
      const briefing = buildMatchBriefing(predictData, isExpert);
      const resultStatus = resolveResultStatus(
        predResult,
        predictData.home_club.team_name,
        predictData.away_club.team_name,
        confPct < 55,
      );
      const top3Scores: TopScoreItem[] = predictData.top_scores
        .slice(0, 3)
        .map((s) => ({
          score: s.score,
          probability_pct: Number((s.probability * 100).toFixed(1)),
        }));

      const hasMatchingBaseline =
        whatIfDirty &&
        baselinePredictData &&
        baselinePredictData.home_club.team_name === predictData.home_club.team_name &&
        baselinePredictData.away_club.team_name === predictData.away_club.team_name &&
        baselinePredictData.season === predictData.season;

      return (
        <section
          className={cn(
            "rounded-xl border bg-surface p-5 sm:p-6 space-y-5",
            whatIfDirty ? "border-warning-border/80" : "border-hairline",
          )}
        >
          {/* Amber What-If active banner */}
          {whatIfDirty ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning-border bg-warning-bg px-3.5 py-2.5 text-xs text-warning-ink">
              <span className="font-semibold">
                Đang xem kịch bản giả định — bấm Đặt lại gốc để về dự báo chính thức
              </span>
              {onResetWhatIf ? (
                <button
                  type="button"
                  onClick={onResetWhatIf}
                  className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1 rounded-md border border-warning-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>Đặt lại gốc</span>
                </button>
              ) : null}
            </div>
          ) : null}

          <MatchupTeamsHeader
            homeTeam={predictData.home_club.team_name}
            awayTeam={predictData.away_club.team_name}
            onInspectClub={inspectClubHistory}
            rightSlot={
              <>
                <Badge tone={whatIfDirty ? "warning" : "info"}>
                  {whatIfDirty
                    ? "Kịch bản giả định"
                    : `Dự báo cặp đấu · Mùa ${predictData.season}`}
                </Badge>
                {predictData.snapshot_date ? (
                  <Badge tone="neutral">
                    Dữ liệu đến {formatDateVi(predictData.snapshot_date)}
                  </Badge>
                ) : null}
              </>
            }
          />

          {/* Hero Verdict (What-If / Historical pair) */}
          <div className="rounded-xl border border-hairline bg-subtle/50 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                {whatIfDirty
                  ? isExpert
                    ? "Mô hình suy luận tương tác tại chỗ (What-If)"
                    : "Kịch bản giả định (Tương tác tại chỗ)"
                  : isExpert
                    ? `Mô hình dự báo lịch sử · Mùa ${predictData.season}`
                    : `Dự báo cặp đấu lịch sử · Mùa ${predictData.season}`}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={briefing.riskBadge.tone}>
                  {briefing.favoriteLabel}
                </Badge>
                <Badge tone={resultStatus.tone}>{resultStatus.label}</Badge>
                <Badge tone="neutral">
                  Mức áp đảo kết quả cao nhất: {confPct}%
                  {confPct < 55 ? " (Chưa rõ nét)" : ""}
                </Badge>
              </div>
            </div>

            <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
              {briefing.headline}
            </h3>

            {isExpert && whatIfDirty ? (
              <p className="mt-2 text-xs text-ink-muted max-w-[68ch] leading-relaxed">
                Mô hình suy luận tương tác tại chỗ tính trực tiếp theo tham số giả lập What-If hiện tại (ở mốc gốc 0 có thể chênh ±1–3% so với bản 4a · M3 tổng hợp).
              </p>
            ) : null}
          </div>

          {/* Before -> After Live Diff Strip */}
          {hasMatchingBaseline ? (
            <div className="rounded-lg border border-info-border/60 bg-info-bg/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-ink-secondary">
                Trước → Sau (So với mốc gốc):
              </span>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono tabular-nums">
                {(
                  [
                    [
                      `${predictData.home_club.team_name} thắng`,
                      baselinePredictData.primary_probs.p_home * 100,
                      predictData.primary_probs.p_home * 100,
                      "%",
                      1,
                    ],
                    [
                      "Hòa",
                      baselinePredictData.primary_probs.p_draw * 100,
                      predictData.primary_probs.p_draw * 100,
                      "%",
                      1,
                    ],
                    [
                      `${predictData.away_club.team_name} thắng`,
                      baselinePredictData.primary_probs.p_away * 100,
                      predictData.primary_probs.p_away * 100,
                      "%",
                      1,
                    ],
                    [
                      "Tổng bàn dự kiến",
                      baselinePredictData.lam_home + baselinePredictData.lam_away,
                      predictData.lam_home + predictData.lam_away,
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
                            ? "text-positive-ink font-semibold"
                            : diff < -threshold
                              ? "text-negative-ink font-semibold"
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

          <ProbabilityStrip
            homeTeam={predictData.home_club.team_name}
            awayTeam={predictData.away_club.team_name}
            pHomePct={pHomePct}
            pDrawPct={pDrawPct}
            pAwayPct={pAwayPct}
            predResult={predResult}
          />

          <ScorelinesGrid
            homeTeam={predictData.home_club.team_name}
            awayTeam={predictData.away_club.team_name}
            predHomeGoals={repH}
            predAwayGoals={repA}
            expHomeGoals={predictData.lam_home}
            expAwayGoals={predictData.lam_away}
            likeliestScore={top3Scores[0]?.score ?? `${repH}-${repA}`}
            topScores={top3Scores}
            resultStatus={resultStatus}
            isExpert={isExpert}
            rho={predictData.rho}
          />
        </section>
      );
    }
    return (
      <EmptyState
        title="Chưa có dữ liệu dự đoán cho cặp đấu này"
        description="Hãy thử tải lại dự đoán hoặc chọn cặp đội khác."
      />
    );
  }

  // =========================================================================
  // CASE A: UPCOMING + !whatIfDirty (Official 4a prediction)
  // =========================================================================
  const active: SystemPredictionRow | SystemPairPredictionRow | null =
    matchedUpcoming ?? (data?.pair && isSameMatchup(data.pair.home_team, data.pair.away_team, homeTeam, awayTeam) ? data.pair : null);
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
        onRetry={refetch}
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

  if (!active) {
    return (
      <div className="rounded-xl border border-hairline bg-surface p-6">
        <EmptyState
          title={`Chưa có nhận định cho cặp ${homeTeam} vs ${awayTeam}`}
          description="Hãy chọn một trận đấu từ danh sách sắp đá hoặc đổi cặp đội để xem phân tích."
        />
      </div>
    );
  }

  const pHomePct = Math.round(active.p_home * 100);
  const pDrawPct = Math.round(active.p_draw * 100);
  const pAwayPct = Math.round(active.p_away * 100);

  const isUncertain = isUncertainConclusion(
    active.conclusion,
    active.conclusion_level,
  );
  const conclusionBadge = resolveConclusionBadge(active.conclusion_level);
  const resultStatus = resolveResultStatus(
    active.pred_result,
    active.home_team,
    active.away_team,
    isUncertain,
  );

  const effectiveDataAsOf = pairData?.data_as_of ?? data.data_as_of;
  const readinessBadge = resolveReadinessBadge(data.readiness_verdict, isExpert);
  const hasQualityWarning =
    active.data_quality_flag !== "ok" || active.model_variant === "fallback";
  const effectiveTopScores = (
    predictData &&
    isSameMatchup(predictData.home_club.team_name, predictData.away_club.team_name, active.home_team, active.away_team) &&
    matrixTopScores && matrixTopScores.length > 0
      ? matrixTopScores
      : active.top_scores
  ).slice(0, 3);
  const confPct = Math.round(active.confidence * 100);

  return (
    <section className="rounded-xl border border-hairline bg-surface p-5 sm:p-6 space-y-5">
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
              <p className="opacity-90">
                {sanitizeAudienceText(active.flag_detail, isExpert)}
              </p>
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

      <MatchupTeamsHeader
        homeTeam={active.home_team}
        awayTeam={active.away_team}
        onInspectClub={inspectClubHistory}
        rightSlot={
          <>
            {isScheduled && matchedUpcoming ? (
              <>
                <Badge tone="neutral">
                  <Calendar size={12} />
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
                <Sparkles size={12} />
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
          </>
        }
      />

      {/* Hero Verdict */}
      <div className="rounded-xl border border-hairline bg-subtle/50 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            {isExpert
              ? "Dự báo chính thức (4a · M3 tổng hợp)"
              : "Nhận định chính từ hệ thống"}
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
            <Badge tone="neutral">
              Mức áp đảo kết quả cao nhất: {confPct}%
              {confPct < 55 ? " (Chưa rõ nét)" : ""}
            </Badge>
          </div>
        </div>

        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
          {sanitizeAudienceText(active.conclusion, isExpert)}
        </h3>

        {isUncertain ? (
          <p className="mt-1.5 text-xs text-ink-secondary max-w-[68ch]">
            {active.home_team} {pHomePct}% vs {active.away_team} {pAwayPct}% — chưa có kết quả vượt trội rõ rệt.
          </p>
        ) : null}

        {isExpert ? (
          <p className="mt-2 text-xs text-ink-muted max-w-[68ch] leading-relaxed">
            {whatIfOpen ? (
              <>
                <strong className="text-ink-secondary">
                  Mô hình suy luận tương tác tại chỗ:
                </strong>{" "}
              </>
            ) : null}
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

      <ProbabilityStrip
        homeTeam={active.home_team}
        awayTeam={active.away_team}
        pHomePct={pHomePct}
        pDrawPct={pDrawPct}
        pAwayPct={pAwayPct}
        predResult={active.pred_result}
      />

      <ScorelinesGrid
        homeTeam={active.home_team}
        awayTeam={active.away_team}
        predHomeGoals={active.pred_home_goals}
        predAwayGoals={active.pred_away_goals}
        expHomeGoals={active.exp_home_goals}
        expAwayGoals={active.exp_away_goals}
        likeliestScore={active.likeliest_score}
        topScores={effectiveTopScores}
        resultStatus={resultStatus}
        isExpert={isExpert}
        rho={predictData?.rho}
      />

      {/* Ngữ cảnh cặp mô phỏng ngoài lịch */}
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

      {isExpert && data.features_sha256 ? (
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-ink-muted pt-1 border-t border-hairline/60">
          <span>variant={active.model_variant}</span>
          <span>flag={active.data_quality_flag}</span>
          <span>sha256={data.features_sha256.slice(0, 12)}</span>
        </div>
      ) : null}
    </section>
  );
}

// =============================================================================
// VÙNG 3 — "Vì sao" (Upcoming key_factors + Historical confidence / Replay signals)
// =============================================================================

interface SignalCheck {
  label: string;
  expected: string;
  actual: string;
}

function fmtSigned(v: number): string {
  const s = Math.abs(v).toLocaleString("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return v > 0 ? `+${s}` : v < 0 ? `−${s}` : "±0,0";
}

function fmtPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return "—";
  return `${(v * 100).toLocaleString("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function buildPrematchSignalChecks(d: Tv6PrematchResponse): SignalCheck[] {
  const a = d.actual;
  if (!a) return [];
  const { home_team: home, away_team: away } = d.match;
  const [hg = 0, ag = 0] = a.score.split("-").map(Number);
  const checks: SignalCheck[] = [];

  const fh = d.form.home;
  const fa = d.form.away;
  if (fh && fa && fh.matches.length && fa.matches.length) {
    const ppgH = fh.points / fh.matches.length;
    const ppgA = fa.points / fa.matches.length;
    const better = Math.abs(ppgH - ppgA) < 0.2 ? null : ppgH > ppgA ? home : away;
    checks.push({
      label: "Phong độ 10 trận",
      expected: better
        ? `${better} có phong độ tốt hơn (${ppgH.toFixed(2)} so với ${ppgA.toFixed(2)} điểm/trận)`
        : "Hai đội ngang phong độ",
      actual: hg === ag ? "Hòa" : `${hg > ag ? home : away} thắng`,
    });
    if (fh.finishing_delta !== null && Math.abs(fh.finishing_delta) >= 2.5) {
      const xgStat = a.stats.find((s) => s.label.startsWith("xG"));
      checks.push({
        label: `Dứt điểm của ${home}`,
        expected: `Đang ${fh.finishing_delta > 0 ? "vượt" : "dưới"} xG ${fmtSigned(fh.finishing_delta)} bàn`,
        actual: xgStat
          ? `Ghi ${hg} bàn, xG trận này ${xgStat.home}`
          : `Ghi ${hg} bàn`,
      });
    }
  }

  const r = d.rest;
  if (r.rest_diff !== null && r.rest_diff !== 0 && r.home && r.away) {
    const fresher = r.rest_diff > 0 ? home : away;
    const freshWon = (r.rest_diff > 0 && hg > ag) || (r.rest_diff < 0 && ag > hg);
    checks.push({
      label: "Ngày nghỉ",
      expected: `${fresher} nghỉ nhiều hơn ${Math.abs(r.rest_diff)} ngày`,
      actual: freshWon ? `${fresher} thắng` : hg === ag ? "Hòa" : `${fresher} không thắng`,
    });
  }

  const ab = d.absences;
  if (
    ab.home &&
    ab.away &&
    ab.home.lost_minutes_share !== null &&
    ab.away.lost_minutes_share !== null
  ) {
    const diff = ab.home.lost_minutes_share - ab.away.lost_minutes_share;
    if (Math.abs(diff) >= 0.03) {
      const weaker = diff > 0 ? home : away;
      checks.push({
        label: "Lực lượng",
        expected: `${weaker} mất nhiều phút thi đấu hơn (${fmtPct(Math.max(ab.home.lost_minutes_share, ab.away.lost_minutes_share))})`,
        actual: hg === ag ? "Hòa" : `${hg > ag ? home : away} thắng`,
      });
    }
  }

  const disc = d.discipline;
  if (disc.referee && disc.referee.yellow_pg !== null) {
    const yh = a.stats.find((s) => s.label === "Thẻ vàng");
    if (yh) {
      checks.push({
        label: `Trọng tài ${disc.referee.name}`,
        expected: `Trung bình ${disc.referee.yellow_pg.toFixed(2)} thẻ vàng/trận`,
        actual: `${Number(yh.home) + Number(yh.away)} thẻ vàng`,
      });
    }
  }
  return checks;
}

export function WhyPredictionCard({
  predictMode,
  isLatestSeason = true,
  homeTeam,
  awayTeam,
  whatIfDirty,
  predictData,
  systemData,
  prematchData,
  prematchLoading = false,
}: WhyPredictionCardProps) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const isExpert = audienceMode === "expert";

  const matchedUpcoming: SystemPredictionRow | null = useMemo(() => {
    if (!systemData?.upcoming?.length) return null;
    return (
      systemData.upcoming.find((m) =>
        isSameMatchup(m.home_team, m.away_team, homeTeam, awayTeam),
      ) ?? null
    );
  }, [systemData, homeTeam, awayTeam]);

  const briefing = useMemo(
    () => (whatIfDirty && predictData ? buildMatchBriefing(predictData, isExpert) : null),
    [whatIfDirty, predictData, isExpert],
  );

  if (predictMode !== "replay" && !isLatestSeason) return null;

  if (predictMode === "replay") {
    if (prematchLoading && !prematchData) {
      return <LoadingSkeleton variant="cards" rows={1} />;
    }
    if (!prematchData?.actual) return null;
    const checks = buildPrematchSignalChecks(prematchData);

    return (
      <section className="rounded-xl border border-hairline bg-surface p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <ClipboardCheck size={14} className="text-info-ink" />
          <span>Tín hiệu trước trận và kết quả thật</span>
        </div>

        {checks.length > 0 ? (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {checks.map((k) => (
              <li
                key={k.label}
                className="rounded-lg border border-hairline bg-subtle/60 px-3.5 py-2.5 text-xs space-y-1"
              >
                <div className="font-semibold text-ink flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-info-ink shrink-0" />
                  <span>{k.label}</span>
                </div>
                <div className="text-ink-secondary">Trước trận: {k.expected}</div>
                <div className="text-ink font-medium">Thực tế: {k.actual}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-ink-muted">
            Không có tín hiệu trước trận nào đủ rõ để đối chiếu.
          </p>
        )}
      </section>
    );
  }

  // UPCOMING MODE
  const active: SystemPredictionRow | SystemPairPredictionRow | null =
    matchedUpcoming ?? (systemData?.pair && isSameMatchup(systemData.pair.home_team, systemData.pair.away_team, homeTeam, awayTeam) ? systemData.pair : null);

  if (!active && !briefing) return null;

  const maxAbsImpact = active
    ? active.key_factors.reduce((max, item) => {
        const v =
          item.impact_pct !== null && Number.isFinite(item.impact_pct)
            ? Math.abs(item.impact_pct)
            : 0;
        return Math.max(max, v);
      }, 0)
    : 0;

  return (
    <section className="rounded-xl border border-hairline bg-surface p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <TrendingUp size={14} className="text-positive-ink" />
          <span>Vì sao mô hình nghiêng về đội này?</span>
        </div>
        {whatIfDirty ? (
          <Badge tone="warning" size="sm">
            Đang xem kịch bản giả định
          </Badge>
        ) : null}
      </div>

      {briefing ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {briefing.reasons.map((r, i) => (
            <div
              key={i}
              className="rounded-lg border border-warning-border/50 bg-warning-bg/20 px-3.5 py-2.5 text-xs"
            >
              <div className="font-semibold text-ink">{r.title}</div>
              <div className="text-ink-secondary mt-1 leading-relaxed max-w-[68ch]">
                {r.detail}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {active ? (
        <>
          {active.key_factors.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {active.key_factors.map((factor, idx) => (
                <FactorBar
                  key={`${factor.label}-${idx}`}
                  factor={factor}
                  homeTeam={active.home_team}
                  awayTeam={active.away_team}
                  maxAbsImpact={maxAbsImpact}
                  isExpert={isExpert}
                />
              ))}
            </div>
          ) : !briefing ? (
            <p className="text-xs text-ink-muted">
              Hai đội tương đối cân bằng trên các yếu tố đầu vào chính.
            </p>
          ) : null}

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
        </>
      ) : null}
    </section>
  );
}
