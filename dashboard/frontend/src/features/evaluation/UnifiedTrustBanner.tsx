"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleHelp,
  ShieldAlert,
  TriangleAlert,
  X,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { formatVerdictLabel } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { formatModuleName } from "@/features/readiness/ModuleStatusGrid";

const MODULE_STATUS_STYLE: Record<
  string,
  { cls: string; icon: typeof Check; label: string }
> = {
  READY: {
    cls: "border-positive-border bg-positive-bg text-positive-ink",
    icon: Check,
    label: "Dùng được",
  },
  READY_WITH_CONDITIONS: {
    cls: "border-warning-border bg-warning-bg text-warning-ink",
    icon: TriangleAlert,
    label: "Có điều kiện",
  },
  NOT_READY: {
    cls: "border-negative-border bg-negative-bg text-negative-ink",
    icon: X,
    label: "Chưa dùng được",
  },
};

const FALLBACK_STATUS_STYLE = {
  cls: "border-neutral-border bg-neutral-bg text-neutral-ink",
  icon: CircleHelp,
  label: "Chưa xác định",
};

function verdictTone(verdict: string | null | undefined): BadgeTone {
  const upper = (verdict ?? "").trim().toUpperCase();
  if (upper === "PASS" || upper === "READY" || upper === "OK") return "positive";
  if (upper === "PASS_WITH_WARNINGS" || upper.includes("WARN") || upper.includes("CONDITIONAL")) {
    return "warning";
  }
  if (upper.includes("FAIL") || upper.includes("BLOCK")) return "negative";
  return "neutral";
}

export function UnifiedTrustBanner({
  nTest,
  accuracy,
}: {
  nTest?: number;
  accuracy?: number;
}) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const openDataQuality = useDashboardStore((s) => s.openDataQuality);
  const isExpert = audienceMode === "expert";

  const readinessQuery = useQuery({
    queryKey: ["readiness-summary"],
    queryFn: () => forecastApi.getReadinessSummary(),
    staleTime: 60_000,
  });

  const trackQuery = useQuery({
    queryKey: ["system", "track-record"],
    queryFn: () => forecastApi.getSystemTrackRecord(),
    staleTime: 60_000,
  });

  const summary = readinessQuery.data?.available ? readinessQuery.data : null;
  const track = trackQuery.data?.available ? trackQuery.data : null;

  if ((readinessQuery.isLoading && !summary) || (trackQuery.isLoading && !track)) {
    return <LoadingSkeleton rows={1} />;
  }

  const rawVerdict = summary?.verdict ?? track?.readiness_verdict ?? null;
  const normalizedVerdict = (rawVerdict ?? "").trim().toUpperCase();
  const minResolved = Math.max(1, track?.min_resolved ?? 30);
  const resolved = Math.max(0, track?.resolved ?? 0);
  const isPublished = track?.publish === true;
  const progressPct = Math.min(100, Math.round((resolved / minResolved) * 100));

  const nTestCount =
    typeof nTest === "number" && Number.isFinite(nTest) ? nTest : null;
  const nTestStr =
    nTestCount !== null ? nTestCount.toLocaleString("vi-VN") : "—";
  const accPctStr =
    typeof accuracy === "number" && Number.isFinite(accuracy)
      ? (accuracy * 100).toFixed(1).replace(".", ",")
      : "—";

  const isFailedVerdict =
    normalizedVerdict.includes("FAIL") || normalizedVerdict.includes("BLOCK");
  const isFullyPassed =
    normalizedVerdict === "PASS" && resolved >= minResolved;

  const headlineSentence = isFullyPassed
    ? "Đáng tin · Đủ kiểm chứng thực tế & dữ liệu đạt chuẩn"
    : isFailedVerdict
      ? `Chưa đạt chuẩn · Kiểm định lịch sử ${nTestStr} trận đạt ${accPctStr}% (cần xử lý cảnh báo dữ liệu · thực chiến ${resolved}/${minResolved} trận)`
      : `Dùng tốt với lưu ý nhỏ · Kiểm định lịch sử ${nTestStr} trận đạt ${accPctStr}% (thực chiến mới đang tích lũy ${resolved}/${minResolved} trận)`;

  const modules = summary?.modules ?? [];
  const badgeText = formatVerdictLabel(rawVerdict, isExpert);
  const badgeTone = verdictTone(rawVerdict);

  return (
    <section
      aria-label="Tổng quan độ tin cậy hệ thống"
      className={`dash-card p-5 space-y-4 border-l-4 ${
        isFullyPassed
          ? "border-l-positive-mark"
          : isFailedVerdict
            ? "border-l-negative-mark"
            : "border-l-warning-mark"
      }`}
    >
      {/* Dòng đầu: 1 kết luận tổng quát + badge trạng thái */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {isFullyPassed ? (
            <CheckCircle2
              size={20}
              aria-hidden="true"
              className="text-positive-ink shrink-0 mt-0.5"
            />
          ) : (
            <ShieldAlert
              size={20}
              aria-hidden="true"
              className={`${isFailedVerdict ? "text-negative-ink" : "text-warning-ink"} shrink-0 mt-0.5`}
            />
          )}
          <div className="space-y-1 min-w-0">
            <h2 className="text-base font-bold text-ink leading-snug max-w-[68ch]">
              {headlineSentence}
            </h2>
            <p className="text-xs text-ink-muted max-w-[68ch] leading-relaxed">
              {isExpert
                ? "Tổng hợp báo cáo sẵn sàng dữ liệu (Readiness) và cổng kiểm chứng thực chiến sau khóa cổng."
                : "Đánh giá gộp từ chất lượng dữ liệu đầu vào và số trận thực tế đã có kết quả đối chiếu."}
            </p>
          </div>
        </div>

        <Badge tone={badgeTone} size="md">
          {badgeText}
        </Badge>
      </div>

      {/* 6 chip trạng thái mô-đun */}
      {modules.length > 0 ? (
        <ul
          aria-label="Trạng thái 6 nhóm tính năng"
          className="flex flex-wrap items-center gap-2"
        >
          {modules.map((mod) => {
            const code = mod.status.trim().toUpperCase();
            const cfg = MODULE_STATUS_STYLE[code] ?? FALLBACK_STATUS_STYLE;
            const StatusIcon = cfg.icon;
            const name = formatModuleName(mod);
            return (
              <li
                key={mod.key}
                title={`${name}: ${cfg.label}`}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${cfg.cls}`}
              >
                <StatusIcon size={13} aria-hidden="true" className="shrink-0" />
                <span>{name}</span>
                <span className="sr-only">({cfg.label})</span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Thanh tiến độ thực chiến + 1 link phụ sang tab Khám phá dữ liệu > Chất lượng */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-3.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
          <div className="text-xs font-medium text-ink-secondary whitespace-nowrap">
            Cổng thực chiến:{" "}
            <span className="font-mono font-bold tabular-nums text-ink">
              {resolved}/{minResolved} trận thực chiến
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.min(resolved, minResolved)}
            aria-valuemin={0}
            aria-valuemax={minResolved}
            aria-label={`Tiến độ kiểm chứng thực chiến: ${resolved} trên ${minResolved} trận`}
            className="h-2 w-36 sm:w-48 max-w-full overflow-hidden rounded-full border border-hairline bg-subtle"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isPublished ? "bg-positive-mark" : "bg-warning-mark"
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-xs text-ink-muted">
            {isPublished
              ? "Đã đủ ngưỡng công bố"
              : `Cần ${minResolved} trận để công bố tỷ lệ đúng`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => openDataQuality()}
          className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1.5 rounded-lg border border-hairline-strong bg-subtle px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-elevated focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink transition-colors cursor-pointer shrink-0"
        >
          <span>Xem chi tiết chất lượng dữ liệu &amp; các lưu ý kỹ thuật</span>
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
