"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CustomSeriesRenderItemReturn, EChartsOption } from "echarts";
import { Activity, ArrowDownRight, ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { getClubVisual } from "@/lib/clubs";
import { cn } from "@/lib/cn";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { StrengthRow, SystemClubIntelResponse } from "@/types/system";

export interface TrueStrengthPanelProps {
  data?: SystemClubIntelResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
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
    txt.includes("thiếu") ||
    txt.includes("fallback") ||
    Boolean(condition)
  ) {
    return "warning" as const;
  }
  return "positive" as const;
}

function formatStrengthReadinessLabel(
  condition: string | null | undefined,
  verdict: string | null | undefined,
  isExpert: boolean,
): string {
  if (isExpert) {
    return `Readiness: ${condition ?? verdict ?? "Điều kiện Readiness"}`;
  }
  const txt = `${condition ?? ""} ${verdict ?? ""}`.toLowerCase();
  if (txt.includes("fail") || txt.includes("block") || txt.includes("khóa")) {
    return "Dữ liệu chưa đạt chuẩn";
  }
  if (
    txt.includes("pass_with_warnings") ||
    txt.includes("warn") ||
    txt.includes("conditional") ||
    txt.includes("cảnh báo") ||
    txt.includes("thiếu") ||
    txt.includes("fallback") ||
    Boolean(condition)
  ) {
    return "Dữ liệu đã kiểm tra · Có lưu ý";
  }
  if (txt.includes("pass") || txt.includes("ready") || txt.trim() === "ok") {
    return "Dữ liệu đạt chuẩn";
  }
  return "Dữ liệu đang kiểm tra";
}

export function TrueStrengthPanel({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
}: TrueStrengthPanelProps) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const storeClub = useDashboardStore((s) => s.selectedClub);
  const storeSetClub = useDashboardStore((s) => s.setSelectedClub);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);

  const selectedClub = propSelectedClub ?? storeClub;
  const onSelectClub = propOnSelectClub ?? storeSetClub;
  const isExpert = audienceMode === "expert";
  const palette = getLabPalette(theme);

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

  const sortedRows = useMemo<StrengthRow[]>(() => {
    const rows = data?.strength_rows ?? [];
    return [...rows].sort((a, b) => {
      if (a.true_strength_rank !== b.true_strength_rank) {
        return a.true_strength_rank - b.true_strength_rank;
      }
      return a.table_rank - b.table_rank;
    });
  }, [data?.strength_rows]);

  const { underrated, overrated } = useMemo(() => {
    const up = sortedRows
      .filter((r) => r.rank_gap >= 3)
      .sort((a, b) => b.rank_gap - a.rank_gap);
    const down = sortedRows
      .filter((r) => r.rank_gap <= -3)
      .sort((a, b) => a.rank_gap - b.rank_gap);
    return { underrated: up, overrated: down };
  }, [sortedRows]);

  const option = useMemo<EChartsOption | null>(() => {
    if (sortedRows.length === 0) return null;

    const teams = sortedRows.map((r) => r.team);

    const connectorData = sortedRows.map((r, idx) => [
      idx,
      r.table_rank,
      r.true_strength_rank,
      r.rank_gap,
    ]);

    const tableScatter = sortedRows.map((r, idx) => {
      const isSel = r.team === selectedClub;
      return {
        value: [idx, r.table_rank],
        teamName: r.team,
        symbolSize: isSel ? 13 : 9,
        itemStyle: {
          color: palette.surface,
          borderColor: isSel ? palette.sky : palette.textSecondary,
          borderWidth: isSel ? 3 : 2,
        },
      };
    });

    const trueScatter = sortedRows.map((r, idx) => {
      const isSel = r.team === selectedClub;
      const color =
        r.rank_gap >= 3
          ? palette.emerald
          : r.rank_gap <= -3
            ? palette.amber
            : palette.violet;
      return {
        value: [idx, r.true_strength_rank],
        teamName: r.team,
        symbolSize: isSel ? 14 : 10,
        itemStyle: {
          color,
          borderColor: isSel ? palette.textPrimary : palette.surface,
          borderWidth: isSel ? 2.5 : 1.5,
        },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: {
          type: "line",
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex;
          if (typeof idx !== "number") return "";
          const row = sortedRows[idx];
          if (!row) return "";

          const gapText =
            row.rank_gap > 0
              ? `+${row.rank_gap} bậc (Thực lực cao hơn BXH)`
              : row.rank_gap < 0
                ? `${row.rank_gap} bậc (Điểm BXH vượt thực lực)`
                : "0 bậc (Khớp thứ hạng)";
          const gapColor =
            row.rank_gap >= 3
              ? palette.emerald
              : row.rank_gap <= -3
                ? palette.amber
                : palette.textSecondary;

          const projHtml =
            row.projected_points !== null
              ? `<div>Điểm dự phóng: <strong style="font-family:${CHART_FONT_MONO}">${row.projected_points.toFixed(1)}</strong></div>`
              : "";
          const expertHtml = isExpert
            ? `<div style="margin-top:3px;font-size:11px;color:${palette.textMuted}">Elo: <span style="font-family:${CHART_FONT_MONO}">${row.elo !== null ? row.elo.toFixed(0) : "—"}</span> · Rest PPG: <span style="font-family:${CHART_FONT_MONO}">${row.pred_rest_ppg !== null ? row.pred_rest_ppg.toFixed(2) : "—"}</span></div>`
            : "";
          const verdictHtml = row.verdict
            ? `<div style="margin-top:4px;font-size:11px;color:${palette.textSecondary}">${escapeHtml(row.verdict)}</div>`
            : "";

          const trueStrengthLabel = isExpert ? "Tầm thật (True Strength)" : "Thực lực thật";
          return `
            <div style="font-weight:700;margin-bottom:4px">${escapeHtml(row.team)}</div>
            <div>BXH thực tế: <strong style="font-family:${CHART_FONT_MONO}">#${row.table_rank}</strong> (${row.points} đ)</div>
            <div>${escapeHtml(trueStrengthLabel)}: <strong style="font-family:${CHART_FONT_MONO}">#${row.true_strength_rank}</strong></div>
            <div>Chênh lệch: <strong style="color:${gapColor};font-family:${CHART_FONT_MONO}">${escapeHtml(gapText)}</strong></div>
            ${projHtml}
            ${expertHtml}
            ${verdictHtml}
          `;
        },
      },
      legend: {
        top: 0,
        right: 8,
        textStyle: {
          color: palette.textSecondary,
          fontSize: 11,
          fontFamily: CHART_FONT_SANS,
        },
        data: ["BXH thực", isExpert ? "Tầm thật (True Strength)" : "Thực lực thật"],
      },
      grid: { top: 44, left: 56, right: 20, bottom: 72 },
      xAxis: {
        type: "category",
        data: teams,
        axisLine: { lineStyle: { color: palette.hairline } },
        axisTick: { show: false },
        axisLabel: {
          interval: 0,
          rotate: 36,
          fontFamily: CHART_FONT_SANS,
          fontSize: 10.5,
          formatter: (val: string) => {
            const code = getClubVisual(val).clubId;
            return val === selectedClub ? `{sel|${code}}` : `{norm|${code}}`;
          },
          rich: {
            sel: {
              color: palette.emerald,
              fontWeight: 700,
              fontFamily: CHART_FONT_MONO,
              fontSize: 11,
            },
            norm: {
              color: palette.textSecondary,
              fontWeight: 500,
              fontFamily: CHART_FONT_MONO,
              fontSize: 10.5,
            },
          },
        },
      },
      yAxis: {
        type: "value",
        min: 1,
        max: 20,
        interval: 1,
        inverse: true,
        name: "Thứ hạng",
        nameLocation: "middle",
        nameGap: 38,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 11,
          fontFamily: CHART_FONT_SANS,
        },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 11,
          formatter: (v: number) => `#${v}`,
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      series: [
        {
          name: "Chênh lệch",
          type: "custom",
          silent: true,
          z: 1,
          renderItem: (_params, api) => {
            const xIdx = Number(api.value(0));
            const tableRank = Number(api.value(1));
            const trueRank = Number(api.value(2));
            const gap = Number(api.value(3));
            const p1 = api.coord([xIdx, tableRank]);
            const p2 = api.coord([xIdx, trueRank]);
            const team = sortedRows[xIdx]?.team;
            const isSel = team === selectedClub;
            const stroke =
              gap >= 3
                ? palette.emerald
                : gap <= -3
                  ? palette.amber
                  : palette.neutral;
            return {
              type: "line",
              shape: {
                x1: p1[0],
                y1: p1[1],
                x2: p2[0],
                y2: p2[1],
              },
              style: {
                stroke,
                lineWidth: isSel ? 3.5 : 2.2,
                opacity: isSel ? 1 : 0.78,
              },
            } satisfies CustomSeriesRenderItemReturn;
          },
          data: connectorData,
        },
        {
          name: "BXH thực",
          type: "scatter",
          z: 3,
          data: tableScatter,
        },
        {
          name: isExpert ? "Tầm thật (True Strength)" : "Thực lực thật",
          type: "scatter",
          z: 4,
          data: trueScatter,
        },
      ],
    };
  }, [sortedRows, selectedClub, theme, isExpert, palette]);

  const chartEvents = useMemo(
    () => ({
      click: (params: unknown) => {
        const p = params as { dataIndex?: number };
        if (typeof p.dataIndex === "number") {
          const row = sortedRows[p.dataIndex];
          if (row) onSelectClub(row.team);
        }
      },
    }),
    [sortedRows, onSelectClub],
  );

  if (isLoading) {
    return <LoadingSkeleton variant="overview" />;
  }

  if (error) {
    return (
      <ErrorBanner
        title="Không thể tải đánh giá thực lực CLB"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
  }

  if (!data || !data.available || sortedRows.length === 0 || !option) {
    return (
      <div className="dash-card">
        <EmptyState
          title="Chưa có dữ liệu True Strength (Mô-đun 1)"
          description="Kiểm tra file strength_current.csv hoặc trạng thái dữ liệu tại tab Readiness."
          onReset={() => setActiveTab("readiness")}
          resetLabel="Mở tab Readiness"
        />
      </div>
    );
  }

  const conditionBadgeLabel = formatStrengthReadinessLabel(
    data.strength_condition,
    data.readiness_verdict,
    isExpert,
  );

  return (
    <div className="space-y-5">
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Activity size={16} className="text-positive-mark shrink-0" />
              <h3 className="dash-card-title">
                {isExpert
                  ? "So sánh BXH thực tế & Tầm thật CLB (True Strength)"
                  : "So sánh BXH thực tế & Thực lực thật CLB"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab("readiness")}
                className="inline-flex items-center gap-1 cursor-pointer group"
                title={
                  data.strength_condition
                    ? `${data.strength_condition} — Mở tab Readiness để xem chi tiết`
                    : "Mở tab Readiness để xem chi tiết điều kiện"
                }
              >
                <Badge
                  tone={getConditionTone(data.strength_condition, data.readiness_verdict)}
                  size="sm"
                >
                  {conditionBadgeLabel}
                  <ArrowUpRight size={11} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                </Badge>
              </button>
            </div>
            <p className="dash-card-subtitle mt-0.5">
              Biểu đồ Dumbbell xếp hạng 1 ở trên cùng: đường nối xanh cho thấy CLB đang đá hay hơn vị trí BXH; đường cam là CLB có điểm số vượt thực lực.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("readiness")}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink hover:border-hairline-strong cursor-pointer"
          >
            {isExpert ? "Kiểm định Readiness →" : "Xem tình trạng dữ liệu →"}
          </button>
        </div>

        <div className="p-4 sm:p-5">
          <EChartBase
            option={option}
            height={390}
            onEvents={chartEvents}
            ariaLabel="Biểu đồ Dumbbell so sánh thứ hạng thực tế và thực lực thật của 20 CLB"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="dash-card">
          <div className="dash-card-header">
            <div className="flex items-center gap-2">
              <TrendingUp size={16} className="text-positive-mark shrink-0" />
              <div>
                <h4 className="dash-card-title">Chơi tốt hơn thứ hạng</h4>
                <p className="dash-card-subtitle">
                  {isExpert
                    ? "Nhóm CLB có thực lực cao hơn BXH hiện tại từ 3 bậc trở lên (rank_gap ≥ +3)"
                    : "Nhóm CLB có thực lực cao hơn vị trí BXH hiện tại từ 3 bậc trở lên"}
                </p>
              </div>
            </div>
            <Badge tone="positive" size="sm">
              {underrated.length} CLB
            </Badge>
          </div>

          {underrated.length === 0 ? (
            <EmptyState
              title="Không có CLB nào lệch ≥ +3 bậc"
              description="Bảng xếp hạng hiện tại phản ánh khá sát thực lực ở nhóm bị đánh giá thấp."
            />
          ) : (
            <div className="divide-y divide-hairline">
              {underrated.map((row) => {
                const isSel = row.team === selectedClub;
                return (
                  <button
                    key={row.team}
                    type="button"
                    onClick={() => onSelectClub(row.team)}
                    className={cn(
                      "w-full text-left px-5 py-3 flex items-start justify-between gap-3 cursor-pointer transition-colors",
                      isSel ? "bg-positive-bg/45" : "hover:bg-subtle/60",
                    )}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <ClubCrest teamName={row.team} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-xs text-ink">
                            {row.team}
                          </span>
                          <Badge tone="positive" size="sm">
                            <ArrowUpRight size={11} />+{row.rank_gap} bậc
                          </Badge>
                        </div>
                        <p className="text-[11px] text-ink-muted mt-1 line-clamp-2">
                          {row.verdict || "Chỉ số nền tảng cao hơn vị trí hiện tại trên BXH."}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-semibold text-ink">
                        BXH #{row.table_rank} → {isExpert ? "Tầm" : "Thực lực"} #{row.true_strength_rank}
                      </div>
                      <div className="font-mono text-[10.5px] text-positive-ink mt-0.5">
                        Dự phóng:{" "}
                        {row.projected_points !== null
                          ? `${row.projected_points.toFixed(1)} đ`
                          : "—"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div className="flex items-center gap-2">
              <TrendingDown size={16} className="text-warning-mark shrink-0" />
              <div>
                <h4 className="dash-card-title">Điểm vượt thực lực</h4>
                <p className="dash-card-subtitle">
                  {isExpert
                    ? "Nhóm CLB có vị trí BXH cao hơn thực lực thật từ 3 bậc trở lên (rank_gap ≤ −3)"
                    : "Nhóm CLB có vị trí BXH cao hơn thực lực thật từ 3 bậc trở lên"}
                </p>
              </div>
            </div>
            <Badge tone="warning" size="sm">
              {overrated.length} CLB
            </Badge>
          </div>

          {overrated.length === 0 ? (
            <EmptyState
              title="Không có CLB nào lệch ≤ −3 bậc"
              description="Không ghi nhận đội bóng nào có điểm số vượt quá xa năng lực nền tảng."
            />
          ) : (
            <div className="divide-y divide-hairline">
              {overrated.map((row) => {
                const isSel = row.team === selectedClub;
                return (
                  <button
                    key={row.team}
                    type="button"
                    onClick={() => onSelectClub(row.team)}
                    className={cn(
                      "w-full text-left px-5 py-3 flex items-start justify-between gap-3 cursor-pointer transition-colors",
                      isSel ? "bg-warning-bg/45" : "hover:bg-subtle/60",
                    )}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <ClubCrest teamName={row.team} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-xs text-ink">
                            {row.team}
                          </span>
                          <Badge tone="warning" size="sm">
                            <ArrowDownRight size={11} />
                            {row.rank_gap} bậc
                          </Badge>
                        </div>
                        <p className="text-[11px] text-ink-muted mt-1 line-clamp-2">
                          {row.verdict || "Thành tích hiện tại tốt hơn chỉ số kiểm soát & cơ hội."}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-semibold text-ink">
                        BXH #{row.table_rank} → {isExpert ? "Tầm" : "Thực lực"} #{row.true_strength_rank}
                      </div>
                      <div className="font-mono text-[10.5px] text-warning-ink mt-0.5">
                        Dự phóng:{" "}
                        {row.projected_points !== null
                          ? `${row.projected_points.toFixed(1)} đ`
                          : "—"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
