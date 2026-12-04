"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { ArrowUpRight, Grid3x3 } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getHeatmapLabelColor,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { SystemSeasonSimResponse } from "@/types/system";
import { formatSimPct } from "./SeasonSimulationPanel";

export interface RankProbabilityHeatmapProps {
  data?: SystemSeasonSimResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
}

const RANKS = Array.from({ length: 20 }, (_, i) => String(i + 1));

function getReadinessTone(verdict: string | null | undefined) {
  const v = (verdict ?? "").toLowerCase();
  if (v.includes("pass") || v.includes("ready") || v === "ok") return "positive" as const;
  if (v.includes("fail") || v.includes("block")) return "negative" as const;
  return "warning" as const;
}

export function RankProbabilityHeatmap({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
}: RankProbabilityHeatmapProps) {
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
    queryKey: ["system", "season-simulation"],
    queryFn: forecastApi.getSystemSeasonSimulation,
    enabled: propData === undefined,
    staleTime: 60_000,
  });

  const data = propData ?? query.data;
  const isLoading = propLoading ?? (propData === undefined && query.isLoading);
  const error = propError ?? (propData === undefined ? query.error : null);
  const handleRetry = onRetry ?? (() => void query.refetch());

  const { teamsOrdered, playedMap, probMap } = useMemo(() => {
    const rows = data?.rows ?? [];
    const rankProbs = data?.rank_probs ?? [];

    const ordered = [...rows]
      .sort((a, b) => {
        if (b.exp_points !== a.exp_points) return b.exp_points - a.exp_points;
        return a.exp_rank - b.exp_rank;
      })
      .map((r) => r.team);

    const played = new Map<string, number>();
    for (const r of rows) {
      played.set(r.team, r.played);
    }

    const probs = new Map<string, number>();
    for (const cell of rankProbs) {
      if (cell.team && cell.rank >= 1 && cell.rank <= 20) {
        probs.set(`${cell.team}::${cell.rank}`, cell.probability);
      }
      if (!ordered.includes(cell.team) && cell.team) {
        ordered.push(cell.team);
      }
    }

    return {
      teamsOrdered: ordered.slice(0, 20),
      playedMap: played,
      probMap: probs,
    };
  }, [data?.rows, data?.rank_probs]);

  const option = useMemo<EChartsOption | null>(() => {
    if (teamsOrdered.length === 0 || probMap.size === 0) return null;

    let maxProb = 0.05;
    for (const p of probMap.values()) {
      if (p > maxProb) maxProb = p;
    }

    const cells: Array<{
      value: [number, number, number];
      label: { color: string };
      itemStyle?: { borderColor: string; borderWidth: number };
    }> = [];

    for (let yIdx = 0; yIdx < teamsOrdered.length; yIdx++) {
      const team = teamsOrdered[yIdx];
      if (!team) continue;
      const isSelected = team === selectedClub;
      for (let xIdx = 0; xIdx < 20; xIdx++) {
        const rank = xIdx + 1;
        const prob = probMap.get(`${team}::${rank}`) ?? 0;
        const ratio = maxProb > 0 ? prob / maxProb : 0;
        cells.push({
          value: [xIdx, yIdx, prob],
          label: {
            color: getHeatmapLabelColor(ratio, theme),
          },
          ...(isSelected
            ? {
                itemStyle: {
                  borderColor: palette.emerald,
                  borderWidth: 1.5,
                },
              }
            : {}),
        });
      }
    }

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: "top",
        formatter: (params: unknown) => {
          const p = params as { value?: [number, number, number] };
          if (!p.value) return "";
          const xIdx = p.value[0] ?? 0;
          const yIdx = p.value[1] ?? 0;
          const prob = p.value[2] ?? 0;
          const team = teamsOrdered[yIdx] ?? "";
          const rank = xIdx + 1;
          const played = playedMap.get(team) ?? 0;
          const zoneLabel =
            rank === 1
              ? "Vô địch"
              : rank <= 4
                ? "Top 4 (UCL)"
                : rank >= 18
                  ? "Nhóm xuống hạng"
                  : "Giữa bảng";
          const formatted = formatSimPct(prob, played);
          const expertDetail = isExpert
            ? `<div style="margin-top:2px;font-size:11px;color:${palette.textMuted}">Chi tiết: <span style="font-family:${CHART_FONT_MONO}">${(prob * 100).toFixed(2)}%</span></div>`
            : "";

          return `
            <div style="font-weight:700;margin-bottom:3px">${escapeHtml(team)}</div>
            <div>Thứ hạng kết thúc: <strong style="font-family:${CHART_FONT_MONO}">#${rank}</strong> <span style="color:${palette.textMuted}">(${escapeHtml(zoneLabel)})</span></div>
            <div>Xác suất: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatted)}</strong></div>
            ${expertDetail}
          `;
        },
      },
      grid: { top: 32, left: 138, right: 24, bottom: 58 },
      xAxis: {
        type: "category",
        data: RANKS,
        name: "Thứ hạng cuối mùa (1 → 20)",
        nameLocation: "middle",
        nameGap: 26,
        axisLine: { show: false },
        axisTick: { show: false },
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 11,
          fontFamily: CHART_FONT_SANS,
        },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 11,
        },
        splitArea: { show: false },
      },
      yAxis: {
        type: "category",
        data: teamsOrdered,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          fontFamily: CHART_FONT_SANS,
          fontSize: 11,
          formatter: (val: string) =>
            val === selectedClub ? `{sel|${val}}` : `{norm|${val}}`,
          rich: {
            sel: {
              color: palette.emerald,
              fontWeight: 700,
              fontSize: 11.5,
              fontFamily: CHART_FONT_SANS,
            },
            norm: {
              color: palette.textSecondary,
              fontWeight: 500,
              fontSize: 11,
              fontFamily: CHART_FONT_SANS,
            },
          },
        },
        splitArea: { show: false },
      },
      visualMap: {
        min: 0,
        max: Number(maxProb.toFixed(2)),
        show: true,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        itemWidth: 11,
        itemHeight: 130,
        text: ["Xác suất cao", "Thấp"],
        textStyle: {
          color: palette.textMuted,
          fontSize: 10.5,
          fontFamily: CHART_FONT_SANS,
        },
        formatter: (value: unknown) => {
          const num = typeof value === "number" ? value : Number(value);
          return formatSimPct(num);
        },
        inRange: {
          color:
            theme === "dark"
              ? ["#131C28", "#113A3B", "#0E7464", "#10B981", "#34D399"]
              : ["#F1F5F9", "#A7F3D0", "#34D399", "#059669", "#065F46"],
        },
      },
      series: [
        {
          name: "Phân phối hạng",
          type: "heatmap",
          data: cells,
          label: {
            show: true,
            fontFamily: CHART_FONT_MONO,
            fontSize: 9.5,
            formatter: (params: unknown) => {
              const p = params as { value?: [number, number, number] };
              const prob = p.value?.[2] ?? 0;
              if (prob < 0.01) return "";
              if (prob >= 0.99) return ">99%";
              const rounded = Math.min(99, Math.max(1, Math.round(prob * 100)));
              return `${rounded}%`;
            },
          },
          itemStyle: {
            borderColor: palette.surface,
            borderWidth: 1.5,
            borderRadius: 3,
          },
          markLine: {
            silent: true,
            symbol: "none",
            data: [
              {
                xAxis: 3.5,
                lineStyle: {
                  color: palette.emerald,
                  type: "dashed",
                  width: 1.6,
                },
                label: {
                  show: true,
                  position: "start",
                  formatter: "Top 4",
                  color: palette.emerald,
                  fontFamily: CHART_FONT_SANS,
                  fontSize: 10,
                  fontWeight: 700,
                  distance: 6,
                },
              },
              {
                xAxis: 16.5,
                lineStyle: {
                  color: palette.rose,
                  type: "dashed",
                  width: 1.6,
                },
                label: {
                  show: true,
                  position: "start",
                  formatter: "Xuống hạng",
                  color: palette.rose,
                  fontFamily: CHART_FONT_SANS,
                  fontSize: 10,
                  fontWeight: 700,
                  distance: 6,
                },
              },
            ],
          },
        },
      ],
    };
  }, [teamsOrdered, probMap, playedMap, selectedClub, theme, isExpert, palette]);

  const chartEvents = useMemo(
    () => ({
      click: (params: unknown) => {
        const p = params as { value?: [number, number, number] };
        const yIdx = p.value?.[1];
        if (typeof yIdx === "number") {
          const team = teamsOrdered[yIdx];
          if (team) onSelectClub(team);
        }
      },
    }),
    [teamsOrdered, onSelectClub],
  );

  if (isLoading) {
    return <LoadingSkeleton variant="overview" />;
  }

  if (error) {
    return (
      <ErrorBanner
        title="Không thể tải ma trận xác suất thứ hạng"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
  }

  if (!data || !data.available || !option) {
    return (
      <div className="dash-card">
        <EmptyState
          title="Chưa có ma trận xác suất thứ hạng 20×20"
          description="Kiểm tra file season_rank_probs.csv hoặc trạng thái dữ liệu tại tab Readiness."
          onReset={() => setActiveTab("readiness")}
          resetLabel="Mở tab Readiness"
        />
      </div>
    );
  }

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Grid3x3 size={16} className="text-info-mark shrink-0" />
            <h3 className="dash-card-title">Bản đồ nhiệt xác suất thứ hạng 20 × 20</h3>
            {data.readiness_verdict ? (
              <button
                type="button"
                onClick={() => setActiveTab("readiness")}
                className="inline-flex items-center gap-1 cursor-pointer group"
              >
                <Badge tone={getReadinessTone(data.readiness_verdict)} size="sm">
                  Readiness: {data.readiness_verdict}
                  <ArrowUpRight size={11} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                </Badge>
              </button>
            ) : null}
          </div>
          <p className="dash-card-subtitle mt-0.5">
            Phân phối xác suất kết thúc ở từng vị trí từ hạng 1 đến 20 (sắp theo điểm kỳ vọng). Đường đứt nét ngăn vùng Top 4 &amp; Xuống hạng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
          <Badge tone="positive" size="sm">
            Top 4 (1–4)
          </Badge>
          <Badge tone="negative" size="sm">
            Xuống hạng (18–20)
          </Badge>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <EChartBase
          option={option}
          height={560}
          onEvents={chartEvents}
          ariaLabel="Heatmap xác suất thứ hạng cuối mùa 20 câu lạc bộ Ngoại Hạng Anh"
        />
      </div>
    </div>
  );
}
