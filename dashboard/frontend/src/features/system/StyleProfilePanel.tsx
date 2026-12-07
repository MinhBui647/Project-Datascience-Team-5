"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CustomSeriesRenderItemReturn, EChartsOption, TooltipComponentOption } from "echarts";
import { ArrowUpRight, Compass, History, Lock, SlidersHorizontal } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { getClubVisual } from "@/lib/clubs";
import { formatVerdictLabel } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { StyleProfileRow, SystemClubIntelResponse } from "@/types/system";

export interface StyleProfilePanelProps {
  data?: SystemClubIntelResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
}

const JITTER_LANES = [0, 0.55, -0.55, 1.05, -1.05] as const;

function subscribeNarrowMedia(cb: () => void) {
  const mq = window.matchMedia("(max-width: 639px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getNarrowMediaSnapshot() {
  return window.matchMedia("(max-width: 639px)").matches;
}

function getNarrowMediaServerSnapshot() {
  return false;
}

function getConditionTone(condition: string | null | undefined, verdict: string | null | undefined) {
  const txt = `${condition ?? ""} ${verdict ?? ""}`.toLowerCase();
  if (txt.includes("fail") || txt.includes("block") || txt.includes("khóa")) {
    return "negative" as const;
  }
  if (
    txt.includes("warn") ||
    txt.includes("conditional") ||
    txt.includes("cảnh báo") ||
    txt.includes("khóa") ||
    txt.includes("0.505") ||
    Boolean(condition)
  ) {
    return "warning" as const;
  }
  return "positive" as const;
}

function formatStyleReadinessLabel(
  condition: string | null | undefined,
  verdict: string | null | undefined,
  isExpert: boolean,
): string {
  if (isExpert) {
    return `Readiness: ${condition ?? verdict ?? "Khóa Trục 2 theo Readiness"}`;
  }
  if (verdict) {
    return formatVerdictLabel(verdict, false);
  }
  const txt = `${condition ?? ""}`.toLowerCase();
  if (txt.includes("fail") || txt.includes("block")) {
    return "Chưa đạt chuẩn";
  }
  return "Đạt chuẩn · Có lưu ý nhỏ";
}

export function StyleProfilePanel({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
}: StyleProfilePanelProps) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const storeClub = useDashboardStore((s) => s.selectedClub);
  const storeSetClub = useDashboardStore((s) => s.setSelectedClub);
  const openDataQuality = useDashboardStore((s) => s.openDataQuality);

  const isControlledClub = propSelectedClub !== undefined;
  const selectedClub = propSelectedClub ?? storeClub;
  const onSelectClub = propOnSelectClub ?? storeSetClub;
  const isExpert = audienceMode === "expert";
  const palette = getLabPalette(theme);
  const isNarrow = useSyncExternalStore(
    subscribeNarrowMedia,
    getNarrowMediaSnapshot,
    getNarrowMediaServerSnapshot,
  );

  const query = useQuery({
    queryKey: ["system", "club-intel"],
    queryFn: forecastApi.getSystemClubIntel,
    enabled: propData === undefined,
    staleTime: 60_000,
  });

  const data = propData ?? query.data;
  const isLoading = propLoading ?? (propData === undefined && query.isLoading);
  const error = propError ?? (propData === undefined ? query.error : null);
  const handleRetry = onRetry ?? (() => void query.refetch());

  const styleRows = useMemo<StyleProfileRow[]>(() => {
    return data?.style_rows ?? [];
  }, [data?.style_rows]);

  const activeRow = useMemo<StyleProfileRow | undefined>(() => {
    if (!selectedClub) return styleRows[0];
    return styleRows.find((r) => r.team === selectedClub);
  }, [styleRows, selectedClub]);

  const axis1Rows = useMemo(() => {
    return styleRows
      .filter((r): r is StyleProfileRow & { axis1: number } => typeof r.axis1 === "number" && Number.isFinite(r.axis1))
      .sort((a, b) => a.axis1 - b.axis1);
  }, [styleRows]);

  const spectrumOption = useMemo<EChartsOption | null>(() => {
    if (axis1Rows.length === 0) return null;

    let maxAbs = 1;
    for (const r of axis1Rows) {
      const abs = Math.abs(r.axis1);
      if (abs > maxAbs) maxAbs = abs;
    }
    const bound = Number((Math.ceil((maxAbs + 0.35) * 10) / 10).toFixed(1));

    // Render non-selected points first, selected club on top
    const orderedPoints = axis1Rows.map((row, idx) => {
      const lane = JITTER_LANES[idx % JITTER_LANES.length] ?? 0;
      const isSel = row.team === activeRow?.team;
      const code = getClubVisual(row.team).clubId;
      return {
        row,
        isSel,
        point: {
          value: [Number(row.axis1.toFixed(3)), lane],
          teamName: row.team,
          symbolSize: isSel ? 18 : 11,
          itemStyle: {
            color: isSel
              ? palette.emerald
              : row.axis1 >= 0
                ? palette.sky
                : palette.violet,
            borderColor: isSel ? palette.textPrimary : palette.surface,
            borderWidth: isSel ? 2.5 : 1.5,
            opacity: isSel ? 1 : 0.85,
          },
          label: {
            show: true,
            position: lane >= 0 ? ("top" as const) : ("bottom" as const),
            distance: isSel ? 7 : 4,
            formatter: isSel ? row.team : code,
            fontFamily: isSel ? CHART_FONT_SANS : CHART_FONT_MONO,
            fontSize: 12,
            fontWeight: isSel ? 700 : 500,
            color: isSel ? palette.emeraldText : palette.textSecondary,
          },
        },
      };
    });

    orderedPoints.sort((a, b) => Number(a.isSel) - Number(b.isSel));

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
          const item =
            typeof p.dataIndex === "number" ? orderedPoints[p.dataIndex] : undefined;
          if (!item) return "";
          const { row } = item;
          const profileHtml = row.profile
            ? `<div style="margin-top:4px;font-size:12px;color:${palette.textSecondary}">${escapeHtml(row.profile)}</div>`
            : "";
          const axisLabel = isExpert ? "Điểm Trục 1 (axis1)" : "Xu hướng lối chơi";
          return `
            <div style="font-weight:700;margin-bottom:3px">${escapeHtml(row.team)}</div>
            <div>${escapeHtml(axisLabel)}: <strong style="font-family:${CHART_FONT_MONO}">${row.axis1 >= 0 ? "+" : ""}${row.axis1.toFixed(2)}</strong></div>
            <div>Số trận phân tích: <strong style="font-family:${CHART_FONT_MONO}">${row.n_matches}</strong></div>
            ${profileHtml}
          `;
        },
      },
      grid: { top: 28, left: 28, right: 28, bottom: 48 },
      xAxis: {
        type: "value",
        min: -bound,
        max: bound,
        name: isNarrow
          ? isExpert
            ? "Trục 1: Trực diện (←) ↔ Kiểm soát (→)"
            : "Trực diện (←) ↔ Kiểm soát (→)"
          : isExpert
            ? "Trục 1 (axis1) — Phổ lối chơi 1D: Trực diện / Phản công (←) ↔ Kiểm soát / Áp đặt (→)"
            : "Xu hướng lối chơi: Trực diện / Phản công (←) ↔ Kiểm soát / Áp đặt (→)",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
          formatter: (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      yAxis: {
        type: "value",
        min: -1.65,
        max: 1.65,
        show: false,
      },
      series: [
        {
          name: isExpert ? "Phổ lối chơi 1D (axis1)" : "Xu hướng lối chơi",
          type: "scatter",
          data: orderedPoints.map((p) => p.point),
          markLine: {
            silent: true,
            symbol: "none",
            data: [
              {
                xAxis: 0,
                lineStyle: { color: palette.borderStrong, type: "dashed", width: 1.5 },
                label: { show: false },
              },
              {
                yAxis: 0,
                lineStyle: { color: palette.hairline, type: "solid", width: 1 },
                label: { show: false },
              },
            ],
          },
        },
      ],
    };
  }, [axis1Rows, activeRow?.team, theme, palette, isExpert, isNarrow]);

  // Keep a lookup matching the exact point order used in spectrumOption
  const spectrumTeamOrder = useMemo(() => {
    const ordered = axis1Rows.map((row) => ({
      team: row.team,
      isSel: row.team === activeRow?.team,
    }));
    ordered.sort((a, b) => Number(a.isSel) - Number(b.isSel));
    return ordered.map((x) => x.team);
  }, [axis1Rows, activeRow?.team]);

  const spectrumEvents = useMemo(
    () => ({
      click: (params: unknown) => {
        const p = params as { dataIndex?: number };
        if (typeof p.dataIndex === "number") {
          const team = spectrumTeamOrder[p.dataIndex];
          if (team) onSelectClub(team);
        }
      },
    }),
    [spectrumTeamOrder, onSelectClub],
  );

  const zScoreOption = useMemo<EChartsOption | null>(() => {
    if (!activeRow || activeRow.metrics.length === 0) return null;

    const metrics = [...activeRow.metrics];
    const labels = metrics.map((m) => m.label);

    let maxAbs = 2.0;
    for (const m of metrics) {
      const abs = Math.abs(m.z_score);
      if (abs > maxAbs) maxAbs = abs;
    }
    const xBound = Number((Math.ceil((maxAbs + (isNarrow ? 0.85 : 0.65)) * 2) / 2).toFixed(1));

    const barData = metrics.map((m) => {
      const isPos = m.z_score >= 0;
      return {
        value: Number(m.z_score.toFixed(2)),
        itemStyle: {
          color: isPos ? palette.emerald : palette.violet,
          borderRadius: isPos ? [0, 4, 4, 0] : [4, 0, 0, 4],
        },
        label: {
          show: true,
          position: isPos ? ("right" as const) : ("left" as const),
          distance: 6,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          color: isPos ? palette.emeraldText : palette.violetText,
          formatter: () => `${isPos ? "+" : ""}${m.z_score.toFixed(2)}`,
        },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex;
          if (typeof idx !== "number") return "";
          const metric = metrics[idx];
          if (!metric) return "";

          const zColor = metric.z_score >= 0 ? palette.emeraldText : palette.violetText;
          const sign = metric.z_score >= 0 ? "+" : "";
          const rankStr = metric.rank > 0 ? `#${metric.rank}/20` : "—";
          const expertNote = isExpert
            ? `<div style="margin-top:2px;font-size:12px;color:${palette.textMuted}">Mã chỉ số: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(metric.key)}</span></div>`
            : "";

          const zLabel = isExpert
            ? "Z-score (so với nhóm cùng tầm Elo)"
            : "Mức chênh lệch so với đội ngang tầm";

          return `
            <div style="font-weight:700;margin-bottom:4px">${escapeHtml(metric.label)}</div>
            <div>CLB: <strong>${escapeHtml(activeRow.team)}</strong></div>
            <div>${escapeHtml(zLabel)}: <strong style="color:${zColor};font-family:${CHART_FONT_MONO}">${sign}${metric.z_score.toFixed(2)}</strong></div>
            <div>Thứ hạng giải đấu: <strong style="font-family:${CHART_FONT_MONO}">${rankStr}</strong></div>
            ${expertNote}
          `;
        },
      },
      grid: isNarrow
        ? { top: 24, left: 24, right: 24, bottom: 48 }
        : { top: 18, left: 176, right: 56, bottom: 44 },
      xAxis: {
        type: "value",
        min: -xBound,
        max: xBound,
        name: isExpert
          ? "Z-score so với nhóm cùng tầm Elo"
          : "Mức chênh lệch so với đội ngang tầm",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
          formatter: (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      yAxis: {
        type: "category",
        data: labels,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: isNarrow
          ? { show: false }
          : {
              color: palette.textSecondary,
              fontFamily: CHART_FONT_SANS,
              fontSize: 12,
              width: 164,
              overflow: "truncate",
            },
      },
      series: [
        {
          name: isExpert ? "Z-score lối chơi" : "Mức chênh lệch so với đội ngang tầm",
          type: "bar",
          barWidth: isNarrow ? 10 : 14,
          data: barData,
          markLine: {
            silent: true,
            symbol: "none",
            data: [
              {
                xAxis: 0,
                lineStyle: { color: palette.borderStrong, width: 1.5, type: "solid" },
                label: { show: false },
              },
            ],
          },
        },
        ...(isNarrow
          ? [
              {
                name: "Nhãn chỉ số",
                type: "custom" as const,
                silent: true,
                tooltip: { show: false },
                z: 4,
                renderItem: (params: unknown, api: { coord: (val: [number, number]) => number[] }) => {
                  const p = params as { dataIndex?: number };
                  const idx = p.dataIndex ?? 0;
                  const metric = metrics[idx];
                  if (!metric) return null;
                  const yCenter = api.coord([0, idx])[1] ?? 0;
                  const leftX = api.coord([-xBound, idx])[0] ?? 24;
                  return {
                    type: "text",
                    style: {
                      text: metric.label,
                      x: leftX,
                      y: yCenter - 10,
                      fill: palette.textSecondary,
                      font: `500 12px ${CHART_FONT_SANS}`,
                      align: "left",
                      verticalAlign: "bottom",
                    },
                  } satisfies CustomSeriesRenderItemReturn;
                },
                data: metrics.map((_, idx) => idx),
              },
            ]
          : []),
      ],
    };
  }, [activeRow, theme, isExpert, palette, isNarrow]);

  if (isLoading) {
    return <LoadingSkeleton variant="overview" />;
  }

  if (error) {
    return (
      <ErrorBanner
        title="Không thể tải hồ sơ phong cách thi đấu"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
  }

  if (!data || !data.available || styleRows.length === 0 || !activeRow) {
    const missingClub = Boolean(data?.available && styleRows.length > 0 && selectedClub && !activeRow);
    return (
      <div className="dash-card">
        <EmptyState
          title={
            missingClub
              ? `${selectedClub} không thuộc nhóm 20 CLB mùa hiện tại`
              : isExpert
                ? "Chưa có dữ liệu phong cách thi đấu (Mô-đun 2)"
                : "Chưa có dữ liệu phong cách thi đấu"
          }
          description={
            missingClub
              ? "Hồ sơ phong cách thi đấu (Mô-đun 2) chỉ tổng hợp cho 20 đội ở mùa giải mới nhất."
              : isExpert
                ? "Kiểm tra file style_profiles.csv hoặc trạng thái dữ liệu tại tab Chất lượng dữ liệu."
                : "Chưa ghi nhận dữ liệu phong cách thi đấu. Kiểm tra trạng thái dữ liệu tại tab Chất lượng dữ liệu."
          }
          onReset={missingClub ? undefined : () => openDataQuality()}
          resetLabel={missingClub ? undefined : "Mở Chất lượng dữ liệu"}
        />
      </div>
    );
  }

  const conditionBadgeLabel = formatStyleReadinessLabel(
    data.style_condition,
    data.readiness_verdict,
    isExpert,
  );

  return (
    <div className="space-y-5">
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Compass size={16} className="text-info-mark shrink-0" />
              <h3 className="dash-card-title">
                {isExpert
                  ? "Phổ phong cách thi đấu 1D (axis1)"
                  : "Xu hướng lối chơi (Trực diện ↔ Kiểm soát)"}
              </h3>
              <button
                type="button"
                onClick={() => openDataQuality()}
                className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1 cursor-pointer group"
                title={
                  data.style_condition
                    ? `${data.style_condition} — Mở tab Chất lượng dữ liệu để xem chi tiết`
                    : "Nhảy tới tab Chất lượng dữ liệu để xem kiểm định ổn định"
                }
              >
                <Badge
                  tone={getConditionTone(data.style_condition, data.readiness_verdict)}
                  size="sm"
                >
                  {conditionBadgeLabel}
                  <ArrowUpRight size={12} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                </Badge>
              </button>
            </div>
            <p className="dash-card-subtitle mt-0.5 max-w-[68ch]">
              {isExpert
                ? "Vị trí 20 CLB trên trục đặc trưng duy nhất đạt chuẩn ổn định (axis1). Bấm vào điểm bất kỳ để đổi CLB phân tích."
                : "Vị trí 20 CLB trên chiều phân tích xu hướng lối chơi đã đạt độ ổn định tin cậy. Bấm vào điểm bất kỳ để đổi CLB."}
            </p>
          </div>

          {!isControlledClub ? (
            <select
              aria-label="Chọn câu lạc bộ xem phong cách"
              value={activeRow.team}
              onChange={(e) => onSelectClub(e.target.value)}
              className="min-h-[44px] md:min-h-[32px] rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-positive-mark cursor-pointer"
            >
              {styleRows.map((r) => (
                <option key={r.team} value={r.team}>
                  {r.team}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="rounded-xl border border-warning-border bg-warning-bg/55 px-4 py-3 text-xs text-warning-ink flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 max-w-[68ch]">
              <Lock size={15} className="shrink-0 mt-0.5" />
              {isExpert ? (
                <div>
                  <div className="font-semibold">
                    Chỉ hiển thị 1 trục duy nhất (axis1) — Trục 2 đã bị khóa
                  </div>
                  <p className="opacity-90 mt-0.5">
                    Kiểm định độ ổn định liên mùa của Trục 2 đạt{" "}
                    <strong className="font-mono">0.505 &lt; 0.7</strong> (dưới ngưỡng tin cậy tối thiểu), do đó hệ thống chủ động khóa biểu đồ 2D để tránh diễn giải sai lệch lối chơi.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="font-semibold">
                    Giới hạn phạm vi phân tích để đảm bảo độ tin cậy
                  </div>
                  <p className="opacity-90 mt-0.5">
                    Chỉ hiển thị 1 chiều phân tích đã đạt độ ổn định tin cậy; chiều thứ 2 tạm ẩn để tránh suy diễn sai lệch
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => openDataQuality()}
              className="inline-flex min-h-[44px] md:min-h-[28px] items-center rounded-lg border border-warning-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle cursor-pointer shrink-0"
            >
              {isExpert ? "Xem kiểm định tại Chất lượng dữ liệu →" : "Xem chất lượng dữ liệu →"}
            </button>
          </div>

          {spectrumOption ? (
            <EChartBase
              option={spectrumOption}
              height={220}
              onEvents={spectrumEvents}
              ariaLabel="Biểu đồ phổ xu hướng lối chơi 1D của 20 câu lạc bộ"
            />
          ) : (
            <EmptyState
              title={isExpert ? "Trục axis1 hiện chưa khả dụng" : "Chiều phân tích lối chơi hiện chưa khả dụng"}
              description={
                isExpert
                  ? "Không có CLB nào đủ ngưỡng usable_axes = 1 trong dữ liệu hiện tại."
                  : "Chưa đủ dữ liệu đạt độ ổn định để hiển thị xu hướng lối chơi."
              }
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="dash-card xl:col-span-8">
          <div className="dash-card-header">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal size={16} className="text-positive-mark shrink-0" />
              <div>
                <h4 className="dash-card-title">
                  {isExpert
                    ? `13 chỉ số phong cách của ${activeRow.team} (Z-Score)`
                    : `13 chỉ số phong cách của ${activeRow.team} (Mức chênh lệch so với đội ngang tầm)`}
                </h4>
                <p className="dash-card-subtitle">
                  {isExpert
                    ? "So sánh lệch chuẩn so với nhóm đội cùng tầm Elo (Xanh: vượt chuẩn z ≥ 0 · Tím: dưới chuẩn z < 0)"
                    : "So sánh mức chênh lệch so với đội ngang tầm (Xanh: cao hơn mức chung · Tím: thấp hơn mức chung)"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <Badge tone="positive" size="sm">
                {isExpert ? "z ≥ 0" : "Cao hơn mức chung"}
              </Badge>
              <Badge tone="info" size="sm">
                {isExpert ? "z < 0" : "Thấp hơn mức chung"}
              </Badge>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            {zScoreOption ? (
              <EChartBase
                option={zScoreOption}
                height={isNarrow ? 640 : 420}
                ariaLabel={`Biểu đồ 13 chỉ số phong cách thi đấu của ${activeRow.team}`}
              />
            ) : (
              <EmptyState
                title="Chưa có 13 chỉ số chi tiết"
                description="Không tìm thấy danh sách metrics cho CLB đang chọn."
              />
            )}
          </div>
        </div>

        <div className="xl:col-span-4 space-y-5">
          <div className="dash-card">
            <div className="dash-card-header">
              <div className="flex items-center gap-2.5">
                <ClubCrest teamName={activeRow.team} size="md" />
                <div>
                  <h4 className="dash-card-title">Giống đội nào trong lịch sử</h4>
                  <p className="dash-card-subtitle">
                    {isExpert
                      ? `Đối chiếu vector 13 chỉ số phong cách (${activeRow.n_matches} trận mùa ${activeRow.season})`
                      : `Đối chiếu 13 chỉ số lối chơi qua ${activeRow.n_matches} trận mùa ${activeRow.season}`}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl border border-hairline bg-subtle/60 p-3.5">
                <div className="text-xs uppercase tracking-wider text-ink-muted font-semibold">
                  Chân dung lối chơi
                </div>
                <p className="text-xs text-ink mt-1.5 leading-relaxed max-w-[68ch]">
                  {activeRow.profile || "Chưa có mô tả phong cách cho CLB này."}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                    <History size={13} /> Mẫu hình tương đồng nhất
                  </span>
                  {isExpert && activeRow.similar_distance !== null ? (
                    <span className="font-mono text-ink-secondary">
                      Khoảng cách d = {activeRow.similar_distance.toFixed(2)}
                    </span>
                  ) : null}
                </div>

                <div className="rounded-xl border border-positive-border bg-positive-bg/45 px-3.5 py-2.5">
                  <div className="text-xs text-positive-ink font-semibold uppercase">
                    Tương đồng #1
                  </div>
                  <div className="text-sm font-bold text-ink mt-0.5">
                    {activeRow.similar_1 ?? "Chưa xác định"}
                  </div>
                </div>

                <div className="rounded-xl border border-hairline bg-subtle/60 px-3.5 py-2.5">
                  <div className="text-xs text-ink-muted font-semibold uppercase">
                    Tương đồng #2
                  </div>
                  <div className="text-sm font-semibold text-ink mt-0.5">
                    {activeRow.similar_2 ?? "Chưa xác định"}
                  </div>
                </div>
              </div>

              {activeRow.axis1 !== null ? (
                <div className="flex items-center justify-between rounded-xl border border-hairline bg-subtle/40 px-3.5 py-2.5 text-xs">
                  <span className="text-ink-muted">
                    {isExpert ? "Tọa độ Trục 1 (axis1)" : "Chỉ số xu hướng lối chơi"}
                  </span>
                  <span className="font-mono font-bold text-ink">
                    {activeRow.axis1 >= 0 ? "+" : ""}
                    {activeRow.axis1.toFixed(2)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
