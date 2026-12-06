"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Info, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { TermHelp } from "@/components/ui/TermHelp";
import { forecastApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { computeDateLagDays, formatDateVi, formatVerdictLabel } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { SeasonSimRow, SystemSeasonSimResponse } from "@/types/system";

export interface SeasonSimulationPanelProps {
  data?: SystemSeasonSimResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
  latestMatchDate?: string | null;
  embedded?: boolean;
}

/**
 * Format simulated season probability strictly avoiding 0% and 100% outputs.
 * - Any value < 1% (including 0 when matches remain or settled) renders as "< 1%"
 * - Any value >= 99% renders as "> 99%"
 */
export function formatSimPct(p: number, played = 0): string {
  if (!Number.isFinite(p)) return "—";
  if (p >= 0.99) return "> 99%";
  if (p < 0.01 || (played < 38 && p <= 0)) return "< 1%";
  const rounded = Math.round(p * 100);
  if (rounded <= 0) return "< 1%";
  if (rounded >= 100) return "> 99%";
  return `${rounded}%`;
}

function getProbCellStyle(
  prob: number,
  kind: "title" | "top4" | "relegation",
): string {
  if (prob < 0.01) return "text-ink-muted";
  if (kind === "title") {
    if (prob >= 0.35) return "bg-positive-bg text-positive-ink font-semibold";
    if (prob >= 0.1) return "bg-positive-bg/50 text-positive-ink font-medium";
    return "text-ink";
  }
  if (kind === "top4") {
    if (prob >= 0.65) return "bg-info-bg text-info-ink font-semibold";
    if (prob >= 0.25) return "bg-info-bg/50 text-info-ink font-medium";
    return "text-ink";
  }
  if (prob >= 0.45) return "bg-negative-bg text-negative-ink font-semibold";
  if (prob >= 0.15) return "bg-warning-bg/70 text-warning-ink font-medium";
  return "text-ink";
}

function getReadinessTone(verdict: string | null | undefined) {
  const v = (verdict ?? "").toLowerCase();
  if (v.includes("warn") || v.includes("conditional")) return "warning" as const;
  if (v.includes("pass") || v.includes("ready") || v === "ok") return "positive" as const;
  if (v.includes("fail") || v.includes("block")) return "negative" as const;
  return "warning" as const;
}

function formatReadinessLabel(verdict: string | null | undefined, isExpert: boolean): string {
  if (!verdict) return isExpert ? "Readiness: N/A" : "Đang kiểm tra dữ liệu";
  if (isExpert) return `Readiness: ${verdict}`;
  return formatVerdictLabel(verdict, false);
}

type MobileProbMetric = "title" | "top4" | "relegation";

const MOBILE_PROB_OPTIONS: ReadonlyArray<{
  key: MobileProbMetric;
  shortLabel: string;
  colHeader: string;
}> = [
  { key: "title", shortLabel: "Vô địch", colHeader: "Vô địch" },
  { key: "top4", shortLabel: "Top 4", colHeader: "Top 4" },
  { key: "relegation", shortLabel: "Rớt", colHeader: "Rớt hạng" },
];

export function SeasonSimulationPanel({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
  latestMatchDate,
  embedded = false,
}: SeasonSimulationPanelProps) {
  const storeClub = useDashboardStore((s) => s.selectedClub);
  const storeSetClub = useDashboardStore((s) => s.setSelectedClub);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const openDataQuality = useDashboardStore((s) => s.openDataQuality);

  const [mobileProbMetric, setMobileProbMetric] = useState<MobileProbMetric>("top4");

  const selectedClub = propSelectedClub ?? storeClub;
  const onSelectClub = propOnSelectClub ?? storeSetClub;
  const isExpert = audienceMode === "expert";

  const query = useQuery({
    queryKey: ["system", "season-simulation"],
    queryFn: forecastApi.getSystemSeasonSimulation,
    enabled: propData === undefined,
    staleTime: 60_000,
  });

  const data = propData ?? query.data;
  const isLoading = propLoading ?? (propData === undefined && query.isLoading);
  const error = propError ?? (propData === undefined ? query.error : null);
  const handleRetry = onRetry ?? (() => void query.refetch());

  const sortedRows = useMemo<SeasonSimRow[]>(() => {
    const rows = data?.rows ?? [];
    return [...rows].sort((a, b) => {
      if (b.exp_points !== a.exp_points) return b.exp_points - a.exp_points;
      if (a.exp_rank !== b.exp_rank) return a.exp_rank - b.exp_rank;
      return b.points - a.points;
    });
  }, [data?.rows]);

  const { minScale, maxScale, hasFallback } = useMemo(() => {
    if (sortedRows.length === 0) {
      return { minScale: 20, maxScale: 100, hasFallback: false };
    }
    let minVal = Infinity;
    let maxVal = -Infinity;
    let fallback = false;
    for (const r of sortedRows) {
      if (r.points_p10 < minVal) minVal = r.points_p10;
      if (r.points_p90 > maxVal) maxVal = r.points_p90;
      if (r.fixtures_fallback_model > 0) fallback = true;
    }
    const padMin = Math.max(0, Math.floor(minVal - 3));
    const padMax = Math.ceil(maxVal + 3);
    return {
      minScale: padMin,
      maxScale: Math.max(padMin + 10, padMax),
      hasFallback: fallback,
    };
  }, [sortedRows]);

  if (isLoading) {
    return embedded ? (
      <div className="p-5">
        <LoadingSkeleton variant="table" rows={5} />
      </div>
    ) : (
      <LoadingSkeleton variant="table" rows={5} />
    );
  }

  if (error) {
    const errNode = (
      <ErrorBanner
        title="Không thể tải dữ liệu mô phỏng mùa giải"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
    return embedded ? <div className="p-5">{errNode}</div> : errNode;
  }

  if (!data || !data.available || sortedRows.length === 0) {
    const emptyNode = (
      <EmptyState
        title="Chưa có dữ liệu mô phỏng mùa giải"
        description={
          isExpert
            ? "Mô-đun 6 chưa ghi nhận kết quả mô phỏng Monte Carlo. Kiểm tra trạng thái dữ liệu tại tab Chất lượng dữ liệu."
            : "Chưa ghi nhận kết quả mô phỏng mùa giải. Kiểm tra trạng thái dữ liệu tại tab Chất lượng dữ liệu."
        }
        onReset={() => openDataQuality()}
        resetLabel="Xem Chất lượng dữ liệu"
      />
    );
    return embedded ? emptyNode : <div className="dash-card">{emptyNode}</div>;
  }

  const scaleSpan = maxScale - minScale;
  const toPct = (val: number) =>
    Math.max(0, Math.min(100, ((val - minScale) / scaleSpan) * 100));

  const activeMobileOption =
    MOBILE_PROB_OPTIONS.find((o) => o.key === mobileProbMetric) ?? MOBILE_PROB_OPTIONS[1]!;

  const simDate = data.data_as_of;
  const lagDays = simDate && latestMatchDate ? computeDateLagDays(simDate, latestMatchDate) : 0;
  const simCutoffLabel = simDate
    ? lagDays > 0 && latestMatchDate
      ? `Số liệu mô phỏng tính đến ${formatDateVi(simDate)} (chậm ${lagDays} ngày so với BXH ${formatDateVi(latestMatchDate)})`
      : `Số liệu mô phỏng tính đến ${formatDateVi(simDate)} (${data.n_sims.toLocaleString("vi-VN")} lượt)`
    : `Mô phỏng ${data.n_sims.toLocaleString("vi-VN")} lượt`;

  const content = (
    <>
      {!embedded ? (
        <div className="dash-card-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Trophy size={16} className="text-positive-mark shrink-0" />
              <h3 className="dash-card-title flex items-center gap-1.5">
                <span>Mô phỏng bảng xếp hạng cuối mùa (Monte Carlo)</span>
                <TermHelp term="monte_carlo" />
              </h3>
              <Badge tone="warning" size="sm" className="text-xs whitespace-normal text-left">
                {simCutoffLabel}
              </Badge>
              {data.readiness_verdict ? (
                <button
                  type="button"
                  onClick={() => openDataQuality()}
                  className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1 cursor-pointer group"
                  title="Mở tab Chất lượng dữ liệu để xem kiểm định điều kiện"
                >
                  <Badge tone={getReadinessTone(data.readiness_verdict)} size="sm">
                    {formatReadinessLabel(data.readiness_verdict, isExpert)}
                    <ArrowUpRight size={12} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                  </Badge>
                </button>
              ) : null}
            </div>
            <p className="dash-card-subtitle mt-0.5 max-w-[68ch]">
              Xếp hạng theo điểm kỳ vọng ({data.n_sims.toLocaleString("vi-VN")} lượt mô phỏng). Bấm chọn CLB để đồng bộ phân tích.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-subtle px-2 py-1">
              <span className="inline-block h-2 w-5 rounded-full bg-info-mark/40 border border-info-mark/60" />
              Khoảng P10–P90
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-subtle px-2 py-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-positive-mark" />
              Điểm kỳ vọng
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-subtle/30 px-4 sm:px-5 py-2.5 text-xs text-ink-muted">
          <p className="max-w-[68ch]">
            Xếp hạng theo điểm kỳ vọng ({data.n_sims.toLocaleString("vi-VN")} lượt mô phỏng). Bấm chọn CLB để đồng bộ phân tích.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-subtle px-2 py-1">
              <span className="inline-block h-2 w-5 rounded-full bg-info-mark/40 border border-info-mark/60" />
              Khoảng P10–P90
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-subtle px-2 py-1">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-positive-mark" />
              Điểm kỳ vọng
            </span>
          </div>
        </div>
      )}

      {/* Bộ chuyển nhanh cột xác suất trên màn hình nhỏ (< 640px) */}
      <div className="flex sm:hidden items-center justify-between gap-2 border-b border-hairline bg-subtle/40 px-3 py-2 text-xs">
        <span className="font-medium text-ink-muted">Cột xác suất:</span>
        <div className="inline-flex rounded-lg border border-hairline bg-surface p-0.5" role="group" aria-label="Chọn loại xác suất hiển thị">
          {MOBILE_PROB_OPTIONS.map((opt) => {
            const active = mobileProbMetric === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => setMobileProbMetric(opt.key)}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-positive-bg text-positive-ink font-semibold"
                    : "text-ink-secondary hover:text-ink",
                )}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-xs uppercase tracking-wider">
              <th className="py-2.5 pl-3 pr-1.5 sm:pl-4 sm:pr-2 text-left w-10 sm:w-16">
                <span className="sm:hidden">#</span>
                <span className="hidden sm:inline">Hạng DK</span>
              </th>
              <th className="py-2.5 px-1.5 sm:px-2 text-left min-w-0 sm:min-w-[165px]">CLB</th>
              <th className="py-2.5 px-1.5 text-right whitespace-nowrap w-[94px] sm:hidden">
                Điểm DK
              </th>
              <th className="hidden sm:table-cell py-2.5 px-3 text-left min-w-[200px]">
                Khoảng điểm P10–P90 &amp; Kỳ vọng
              </th>
              <th className="py-2.5 pl-1.5 pr-3 text-right whitespace-nowrap w-[68px] sm:hidden">
                {activeMobileOption.colHeader}
              </th>
              <th className="hidden sm:table-cell py-2.5 px-2.5 text-right whitespace-nowrap">Vô địch</th>
              <th className="hidden sm:table-cell py-2.5 px-2.5 text-right whitespace-nowrap">Top 4</th>
              <th className="hidden sm:table-cell py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap">Xuống hạng</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {sortedRows.map((row, idx) => {
              const simRank = idx + 1;
              const isSelected = row.team === selectedClub;
              const p10Pct = toPct(row.points_p10);
              const p90Pct = toPct(row.points_p90);
              const expPct = toPct(row.exp_points);
              const widthPct = Math.max(2, p90Pct - p10Pct);

              const zoneSeparator =
                simRank === 4 || simRank === 17
                  ? "border-b-2 border-b-hairline-strong"
                  : "";

              const mobileProbVal =
                mobileProbMetric === "title"
                  ? row.p_title
                  : mobileProbMetric === "top4"
                    ? row.p_top4
                    : row.p_relegation;

              return (
                <tr
                  key={row.team}
                  tabIndex={0}
                  aria-selected={isSelected}
                  aria-label={`Hạng dự kiến #${simRank} ${row.team}: ${row.exp_points.toFixed(1)} điểm kỳ vọng`}
                  onClick={() => onSelectClub(row.team)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectClub(row.team);
                    }
                  }}
                  className={cn(
                    "cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-positive-mark",
                    isSelected
                      ? "bg-positive-bg/45 hover:bg-positive-bg/60"
                      : "hover:bg-subtle/60",
                    zoneSeparator,
                  )}
                >
                  <td className="py-2.5 pl-3 pr-1.5 sm:pl-4 sm:pr-2 align-middle">
                    <div className="flex items-center gap-1 sm:gap-1.5">
                      <span
                        className={cn(
                          "inline-block h-4 w-1 rounded-full shrink-0",
                          simRank <= 4
                            ? "bg-positive-mark"
                            : simRank >= 18
                              ? "bg-negative-mark"
                              : "bg-transparent",
                        )}
                      />
                      <span className="font-mono tabular-nums font-semibold text-ink">
                        #{simRank}
                      </span>
                      {isExpert ? (
                        <span className="hidden sm:inline font-mono text-xs text-ink-muted">
                          ({row.exp_rank.toFixed(1)})
                        </span>
                      ) : null}
                    </div>
                  </td>

                  <td className="py-2.5 px-1.5 sm:px-2 align-middle max-w-[160px] sm:max-w-none">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <ClubCrest
                        teamName={row.team}
                        shortCode={row.club_id}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div
                          className={cn(
                            "truncate text-xs",
                            isSelected
                              ? "font-bold text-positive-ink"
                              : "font-medium text-ink",
                          )}
                        >
                          {row.team}
                        </div>
                        <div className="text-xs text-ink-muted font-mono truncate">
                          {row.played} tr · {row.points}đ
                          {isExpert ? (
                            <span className="hidden sm:inline">
                              {" "}· HS {row.goal_diff >= 0 ? "+" : ""}
                              {row.goal_diff}
                            </span>
                          ) : null}
                        </div>
                        {isExpert ? (
                          <div className="hidden sm:block text-xs text-ink-muted font-mono">
                            Hạng khả dĩ nhất: #{row.most_likely_rank} ({formatSimPct(row.p_most_likely_rank, row.played)})
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </td>

                  {/* Mobile Điểm DK + thanh micro-bar 4px P10–P90 */}
                  <td className="py-2.5 px-1.5 text-right align-middle sm:hidden">
                    <div className="font-mono tabular-nums font-semibold text-ink text-xs">
                      {row.exp_points.toFixed(1)} đ
                    </div>
                    <div
                      className="relative mt-1 h-1 w-full rounded-full bg-subtle border border-hairline"
                      title={`P10: ${row.points_p10.toFixed(1)} | Kỳ vọng: ${row.exp_points.toFixed(1)} | P90: ${row.points_p90.toFixed(1)}`}
                    >
                      <div
                        className="absolute top-0 h-full rounded-full bg-info-mark/65"
                        style={{
                          left: `${p10Pct}%`,
                          width: `${widthPct}%`,
                        }}
                      />
                      <div
                        className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-positive-mark border border-surface"
                        style={{ left: `${expPct}%` }}
                      />
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-xs text-ink-muted">
                      {Math.round(row.points_p10)}–{Math.round(row.points_p90)}
                    </div>
                  </td>

                  {/* Desktop Khoảng điểm P10–P90 & Kỳ vọng */}
                  <td className="hidden sm:table-cell py-2.5 px-3 align-middle">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="relative h-4 flex-1 min-w-[110px] flex items-center"
                        title={`P10: ${row.points_p10.toFixed(1)} | Kỳ vọng: ${row.exp_points.toFixed(1)} | P90: ${row.points_p90.toFixed(1)}`}
                      >
                        <div className="w-full h-1.5 rounded-full bg-subtle border border-hairline" />
                        <div
                          className="absolute h-2 rounded-full bg-info-mark/45 border border-info-mark/70"
                          style={{
                            left: `${p10Pct}%`,
                            width: `${widthPct}%`,
                          }}
                        />
                        <div
                          className={cn(
                            "absolute h-3 w-3 -translate-x-1/2 rounded-full border-2 border-surface shadow-sm",
                            isSelected ? "bg-positive-mark scale-110" : "bg-positive-mark",
                          )}
                          style={{ left: `${expPct}%` }}
                        />
                      </div>
                      <div className="w-[74px] text-right shrink-0">
                        <div className="font-mono tabular-nums font-semibold text-ink text-xs">
                          {row.exp_points.toFixed(1)} đ
                        </div>
                        <div className="font-mono tabular-nums text-xs text-ink-muted">
                          {Math.round(row.points_p10)}–{Math.round(row.points_p90)}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Mobile 1 cột xác suất theo nút chuyển nhanh */}
                  <td
                    className={cn(
                      "py-2.5 pl-1.5 pr-3 text-right align-middle font-mono tabular-nums whitespace-nowrap sm:hidden",
                      getProbCellStyle(mobileProbVal, mobileProbMetric),
                    )}
                  >
                    {formatSimPct(mobileProbVal, row.played)}
                  </td>

                  {/* Desktop 3 cột xác suất */}
                  <td
                    className={cn(
                      "hidden sm:table-cell py-2.5 px-2.5 text-right align-middle font-mono tabular-nums whitespace-nowrap",
                      getProbCellStyle(row.p_title, "title"),
                    )}
                  >
                    {formatSimPct(row.p_title, row.played)}
                  </td>

                  <td
                    className={cn(
                      "hidden sm:table-cell py-2.5 px-2.5 text-right align-middle font-mono tabular-nums whitespace-nowrap",
                      getProbCellStyle(row.p_top4, "top4"),
                    )}
                  >
                    {formatSimPct(row.p_top4, row.played)}
                  </td>

                  <td
                    className={cn(
                      "hidden sm:table-cell py-2.5 pl-2.5 pr-4 text-right align-middle font-mono tabular-nums whitespace-nowrap",
                      getProbCellStyle(row.p_relegation, "relegation"),
                    )}
                  >
                    {formatSimPct(row.p_relegation, row.played)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="border-t border-hairline bg-subtle/40 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <Info size={12} className="shrink-0" />
            {isExpert ? (
              <span>
                <strong className="text-ink-secondary font-mono">
                  n_sims = {data.n_sims.toLocaleString("vi-VN")}
                </strong>
                {data.sigma !== null ? ` · σ = ${data.sigma.toFixed(2)}` : ""}
              </span>
            ) : (
              <span>
                Ước lượng từ{" "}
                <strong className="text-ink-secondary">
                  {data.n_sims.toLocaleString("vi-VN")} lượt mô phỏng
                </strong>{" "}
                mùa giải có tính biến động phong độ
              </span>
            )}
          </span>
          {propData === undefined ? (
            <span>
              Dữ liệu tính đến:{" "}
              <strong className="text-ink-secondary font-mono">
                {data.data_as_of ?? "Không rõ"}
              </strong>
            </span>
          ) : null}
          {!embedded ? (
            <span>
              {isExpert ? (
                <>
                  Readiness:{" "}
                  <strong className="text-ink-secondary">
                    {data.readiness_verdict ?? "N/A"}
                  </strong>
                </>
              ) : (
                <strong className="text-ink-secondary">
                  {formatReadinessLabel(data.readiness_verdict, false)}
                </strong>
              )}
            </span>
          ) : null}
          {hasFallback ? (
            <span className="text-warning-ink">
              {isExpert
                ? "* Một số trận chưa đủ feature sử dụng mô hình fallback."
                : "* Một số trận thiếu dữ liệu chi tiết được tính bằng mô hình dự phòng."}
            </span>
          ) : null}
        </div>
        {!embedded ? (
          <button
            type="button"
            onClick={() => openDataQuality()}
            className="inline-flex min-h-[44px] md:min-h-[28px] items-center text-info-ink hover:underline font-medium cursor-pointer"
          >
            {isExpert ? "Chi tiết kiểm định Readiness →" : "Xem chất lượng dữ liệu →"}
          </button>
        ) : null}
      </div>
    </>
  );

  return embedded ? content : <div className="dash-card">{content}</div>;
}
