"use client";

import { useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { AlertTriangle, ArrowDownRight, ChevronDown, Database, Info, ScanLine } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle, getReadableTextOnBg, interpolateHex } from "@/components/charts/chartTheme";

const COVERAGE_STOPS_DARK = ["#131C28", "#0F3B36", "#065F46", "#10B981", "#34D399"] as const;
const COVERAGE_STOPS_LIGHT = ["#F1F5F9", "#A7F3D0", "#34D399", "#047857", "#065F46"] as const;
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";

import { EdaAnomaliesPanel } from "./EdaAnomaliesPanel";

const number = (n: number) => n.toLocaleString("vi-VN");

export function EdaDataQualityView({ season: seasonProp }: { season?: string } = {}) {
  const theme = useDashboardStore((s) => s.theme);
  const storeSeason = useDashboardStore((s) => s.season);
  const activeSeason = seasonProp ?? storeSeason;
  const isExpert = useDashboardStore((s) => s.audienceMode === "expert");
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const query = useQuery({
    queryKey: ["eda-diagnostics", activeSeason],
    queryFn: () => forecastApi.getEdaDiagnostics({ season: activeSeason }),
    placeholderData: keepPreviousData,
    enabled: Boolean(activeSeason),
  });
  const data = query.data;
  const heatmap = useMemo<EChartsOption | null>(() => {
    if (!data?.coverage.length) return null;
    const seasons = data.seasons.map((s) => s.season);
    return {
      aria: { enabled: true },
      tooltip: {
        ...getLabTooltipStyle(theme),
        formatter: (params: unknown) => {
          const index = (params as { dataIndex: number }).dataIndex;
          const cell = data.coverage[index];
          return cell ? `<strong>${escapeHtml(cell.metric)}</strong><br/>Mùa ${escapeHtml(cell.season)}<br/>${number(cell.n_valid)} / ${number(cell.n_total)} trận<br/><strong>${cell.coverage_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% có dữ liệu</strong>` : "";
        },
      },
      grid: { top: 10, left: 142, right: 16, bottom: 108 },
      xAxis: {
        type: "category", data: seasons, splitArea: { show: false },
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: palette.textMuted, rotate: 45, fontSize: 12, fontFamily: CHART_FONT_MONO, interval: 0 },
      },
      yAxis: {
        type: "category", data: data.metrics, inverse: true,
        axisLine: { show: false }, axisTick: { show: false },
        axisLabel: { color: palette.textSecondary, fontSize: 12, width: 132, overflow: "truncate" },
      },
      visualMap: {
        min: 0, max: 100, orient: "horizontal", left: "center", bottom: 1,
        itemWidth: 11, itemHeight: 100, text: ["Đầy đủ", "Thiếu"],
        textStyle: { color: palette.textMuted, fontSize: 12 },
        inRange: { color: [...(theme === "dark" ? COVERAGE_STOPS_DARK : COVERAGE_STOPS_LIGHT)] },
        calculable: false,
      },
      dataZoom: [
        { type: "slider", xAxisIndex: 0, bottom: 44, height: 14, borderColor: palette.hairline, showDetail: false, brushSelect: false, start: 0, end: 100 },
        { type: "inside", xAxisIndex: 0, zoomOnMouseWheel: false, moveOnMouseWheel: false },
      ],
      series: [{
        type: "heatmap", itemStyle: { borderColor: palette.surface, borderWidth: 2 },
        label: { show: true, fontSize: 12, fontFamily: CHART_FONT_MONO, formatter: (p: unknown) => `${Math.round((p as { value: number[] }).value[2] ?? 0)}` },
        emphasis: { itemStyle: { borderColor: palette.textSecondary, borderWidth: 2 } },
        data: data.coverage.map((cell) => {
          const stops = theme === "dark" ? COVERAGE_STOPS_DARK : COVERAGE_STOPS_LIGHT;
          return {
            value: [seasons.indexOf(cell.season), data.metrics.indexOf(cell.metric), cell.coverage_pct],
            label: { color: getReadableTextOnBg(interpolateHex(stops, cell.coverage_pct / 100), theme) },
            ...(cell.season === activeSeason ? { itemStyle: { borderColor: palette.borderStrong, borderWidth: 2 } } : {}),
          };
        }),
      }],
      media: [
        { query: { maxWidth: 760 }, option: { grid: { left: 118 }, yAxis: { axisLabel: { width: 108, fontSize: 12 } }, series: [{ label: { show: false } }], dataZoom: [{ start: 65, end: 100 }] } },
      ],
    };
  }, [activeSeason, data, palette, theme]);

  if (query.isLoading) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !data) return <ErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  if (!data?.n_matches) return <EmptyState title="Chưa có dữ liệu để kiểm định" description="Chọn một mùa có trận đấu đã được ghi nhận." />;

  const selectedCells = data.coverage.filter((c) => c.season === data.season);
  const leastCovered = [...selectedCells].sort((a, b) => a.coverage_pct - b.coverage_pct)[0];
  const complete = data.seasons.filter((s) => s.complete).length;
  const qualityChecks = data.anomalies.filter((row) => row.key !== "goal_burst");
  const flagged = qualityChecks.filter((row) => row.count > 0).length;
  const warnings = qualityChecks.filter((row) => row.severity === "warning" && row.count > 0).length;
  const applicable = qualityChecks.filter((row) => (row.n_checked ?? 0) > 0).length;
  const QualityIcon = warnings ? AlertTriangle : flagged ? Info : ScanLine;
  const qualitySummary = warnings
    ? `${number(warnings)} quy tắc phát hiện số liệu cần đối chiếu`
    : flagged ? `${number(flagged)} quy tắc có lưu ý về dữ liệu` : `${applicable} / ${qualityChecks.length} quy tắc có dữ liệu để kiểm tra`;

  const scopeLabel = data.season === "all" ? "Toàn bộ lịch sử" : `Mùa ${data.season}`;

  return (
    <div className="space-y-5" aria-busy={query.isFetching}>
      <div className="flex flex-col gap-3 border-l-2 border-info-mark pl-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-info-ink"><ScanLine size={13} /> EDA · Kiểm định dữ liệu</div>
          <h2 className="text-xl font-semibold tracking-tight text-ink">
            {data.season === "all" ? `Độ phủ dữ liệu qua ${data.seasons.length} mùa` : `Độ phủ dữ liệu mùa ${data.season}`}
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-ink-secondary">Theo dõi chỉ số thiếu theo mùa và các trận cần đối chiếu.</p>
        </div>
        <Badge tone="neutral">{scopeLabel}{query.isFetching ? " · Đang cập nhật" : ""}</Badge>
      </div>

      <RuledKpiStrip items={[
        { label: data.season === "all" ? "Tổng số trận trong phạm vi" : "Trận trong mùa đang chọn", value: number(data.n_matches), sublabel: scopeLabel, tone: "violet" },
        { label: "Mùa đủ trận trong lịch sử", value: `${complete} / ${data.seasons.length}`, sublabel: "Đủ lịch hai lượt và số trận mỗi đội", tone: "emerald" },
        { label: "Trận có số liệu kiểm soát bóng dùng được", value: number(data.possession_valid), sublabel: `${number(data.possession_excluded)} trận không được dùng cho phần kiểm soát bóng`, tone: "emerald" },
        { label: "Quy tắc có dữ liệu để kiểm tra", value: `${applicable} / ${qualityChecks.length}`, sublabel: `${warnings} quy tắc có số liệu cần đối chiếu · ${flagged - warnings} có lưu ý`, tone: warnings ? "amber" : "violet" },
      ]} />

      <section className="dash-card">
        <div className="dash-card-header">
          <div><h3 className="dash-card-title">Bản đồ độ phủ chỉ số theo mùa</h3><p className="dash-card-subtitle">Ô càng đậm càng đủ số liệu; rê chuột để xem số trận.</p></div>
          <Database size={17} className="shrink-0 text-positive-ink" />
        </div>
        <div className="dash-card-body">
          {heatmap ? <EChartBase option={heatmap} height={Math.max(330, data.metrics.length * 39 + 110)} ariaLabel="Bản đồ tỷ lệ dữ liệu hiện có theo mùa và nhóm thống kê" /> : <EmptyState title="Chưa có thông tin độ phủ" />}
        </div>
        <div className="dash-card-footer flex-wrap gap-2">
          <span className="inline-flex items-center gap-1.5"><ArrowDownRight size={13} className="text-info-ink" />{leastCovered ? `${leastCovered.metric}: ${leastCovered.coverage_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% có dữ liệu ở mùa ${data.season}` : "Chọn mùa ở bộ lọc chung để xem độ phủ chi tiết"}</span>
          <span>Thiếu số liệu không có nghĩa giá trị bằng 0.</span>
        </div>
      </section>

      <details className="group rounded-lg border border-hairline bg-surface">
        <summary className="flex min-h-[44px] cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="inline-flex min-w-0 items-start gap-2.5 text-ink-secondary">
            <QualityIcon size={16} className={`mt-0.5 shrink-0 ${warnings ? "text-warning-ink" : "text-info-ink"}`} aria-hidden="true" />
            <span className="leading-relaxed"><strong className="font-semibold text-ink">Kiểm tra tính nhất quán</strong><span className="mx-1.5" aria-hidden="true">·</span>{qualitySummary}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-info-ink">Xem chi tiết<ChevronDown size={14} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" /></span>
        </summary>
        <div className="border-t border-hairline">
          <EdaAnomaliesPanel data={{ ...data, anomalies: qualityChecks }} isExpert={isExpert} embedded />
        </div>
      </details>
    </div>
  );
}
