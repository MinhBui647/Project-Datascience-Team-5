"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ECharts, EChartsOption, TooltipComponentOption } from "echarts";
import { ArrowUpRight, BarChart3, Grid3x3 } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getReadableTextOnBg,
  getSmartTooltipPosition,
  interpolateHex,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { getClubVisual } from "@/lib/clubs";
import { formatVerdictLabel } from "@/lib/formatters";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { SystemSeasonSimResponse } from "@/types/system";
import { formatSimPct } from "./SeasonSimulationPanel";

const HEATMAP_STOPS_DARK = ["#131C28", "#0F3B36", "#065F46", "#10B981", "#34D399"] as const;
const HEATMAP_STOPS_LIGHT = ["#F1F5F9", "#A7F3D0", "#34D399", "#047857", "#065F46"] as const;

export interface RankProbabilityHeatmapProps {
  data?: SystemSeasonSimResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
  embedded?: boolean;
}

const RANKS = Array.from({ length: 20 }, (_, i) => String(i + 1));

function subscribeMobileMedia(cb: () => void) {
  const mq = window.matchMedia("(max-width: 767px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMobileMediaSnapshot() {
  return window.matchMedia("(max-width: 767px)").matches;
}

function getMobileMediaServerSnapshot() {
  return false;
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

export function RankProbabilityHeatmap({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
  embedded = false,
}: RankProbabilityHeatmapProps) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const storeClub = useDashboardStore((s) => s.selectedClub);
  const storeSetClub = useDashboardStore((s) => s.setSelectedClub);
  const openDataQuality = useDashboardStore((s) => s.openDataQuality);

  const isMobile = useSyncExternalStore(
    subscribeMobileMedia,
    getMobileMediaSnapshot,
    getMobileMediaServerSnapshot,
  );
  const [showFullMatrix, setShowFullMatrix] = useState(false);
  const [focusedRank, setFocusedRank] = useState<number>(1);
  const chartInstanceRef = useRef<ECharts | null>(null);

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

  const activeClub = useMemo(() => {
    if (selectedClub && teamsOrdered.includes(selectedClub)) return selectedClub;
    return teamsOrdered[0] ?? "";
  }, [selectedClub, teamsOrdered]);

  const useShortLabels = isMobile && showFullMatrix;

  const option = useMemo<EChartsOption | null>(() => {
    if (teamsOrdered.length === 0 || probMap.size === 0) return null;

    let maxProb = 0.05;
    for (const p of probMap.values()) {
      if (p > maxProb) maxProb = p;
    }
    const visualMax = Math.max(0.05, Math.ceil(maxProb * 100) / 100);

    const stops = theme === "dark" ? HEATMAP_STOPS_DARK : HEATMAP_STOPS_LIGHT;

    const cells: Array<{
      value: [number, number, number];
      label: { color: string };
      itemStyle?: { borderColor: string; borderWidth: number };
    }> = [];

    for (let yIdx = 0; yIdx < teamsOrdered.length; yIdx++) {
      const team = teamsOrdered[yIdx];
      if (!team) continue;
      const isSelected = team === activeClub;
      for (let rank = 1; rank <= 20; rank++) {
        const prob = probMap.get(`${team}::${rank}`) ?? 0;
        const ratio = visualMax > 0 ? prob / visualMax : 0;
        const cellHex = interpolateHex(stops, ratio);
        cells.push({
          value: [rank - 1, yIdx, prob],
          label: {
            color: getReadableTextOnBg(cellHex, theme),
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
        position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
        formatter: (params: unknown) => {
          const p = params as { value?: [number, number, number] };
          if (!p.value) return "";
          const rank = Math.round(p.value[0] ?? 0) + 1;
          const yIdx = p.value[1] ?? 0;
          const prob = p.value[2] ?? 0;
          const team = teamsOrdered[yIdx] ?? "";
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
            ? `<div style="margin-top:2px;font-size:12px;color:${palette.textMuted}">Chi tiết: <span style="font-family:${CHART_FONT_MONO}">${(prob * 100).toFixed(2)}%</span></div>`
            : "";

          return `
            <div style="font-weight:700;margin-bottom:3px">${escapeHtml(team)}</div>
            <div>Thứ hạng kết thúc: <strong style="font-family:${CHART_FONT_MONO}">#${rank}</strong> <span style="color:${palette.textMuted}">(${escapeHtml(zoneLabel)})</span></div>
            <div>Xác suất: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatted)}</strong></div>
            ${expertDetail}
          `;
        },
      },
      grid: {
        top: 46,
        left: useShortLabels ? 62 : 148,
        right: 20,
        bottom: 84,
      },
      xAxis: [
        {
          type: "category",
          data: RANKS,
          name: "Thứ hạng cuối mùa (1 → 20)",
          nameLocation: "middle",
          nameGap: 28,
          axisLine: { show: false },
          axisTick: { show: false },
          splitLine: { show: false },
          nameTextStyle: {
            color: palette.textMuted,
            fontSize: 12,
            fontFamily: CHART_FONT_SANS,
          },
          axisLabel: {
            color: palette.textSecondary,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            interval: 0,
            hideOverlap: true,
          },
          splitArea: { show: false },
        },
        {
          type: "value",
          min: 0.5,
          max: 20.5,
          show: false,
          splitLine: { show: false },
        },
      ],
      yAxis: {
        type: "category",
        data: teamsOrdered,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          fontFamily: useShortLabels ? CHART_FONT_MONO : CHART_FONT_SANS,
          fontSize: 12,
          formatter: (val: string) => {
            const label = useShortLabels ? getClubVisual(val).clubId : val;
            return val === activeClub ? `{sel|${label}}` : `{norm|${label}}`;
          },
          rich: {
            sel: {
              color: palette.emeraldText,
              fontWeight: 700,
              fontSize: 12,
              fontFamily: useShortLabels ? CHART_FONT_MONO : CHART_FONT_SANS,
            },
            norm: {
              color: palette.textSecondary,
              fontWeight: 500,
              fontSize: 12,
              fontFamily: useShortLabels ? CHART_FONT_MONO : CHART_FONT_SANS,
            },
          },
        },
        splitArea: { show: false },
      },
      visualMap: {
        min: 0,
        max: visualMax,
        seriesIndex: 0,
        show: true,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        itemWidth: 12,
        itemHeight: 130,
        text: ["Xác suất cao", "Thấp"],
        textStyle: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
        formatter: (value: unknown) => {
          const num = typeof value === "number" ? value : Number(value);
          return formatSimPct(num);
        },
        inRange: {
          color: [...stops],
        },
      },
      series: [
        {
          name: "Phân phối hạng",
          type: "heatmap",
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: cells,
          label: {
            show: true,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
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
        },
        {
          name: "Mốc phân vùng",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 0,
          data: [],
          silent: true,
          tooltip: { show: false },
          markLine: {
            silent: true,
            symbol: "none",
            data: [
              {
                xAxis: 4.5,
                lineStyle: {
                  color: palette.emerald,
                  type: "dashed",
                  width: 1.6,
                },
                label: {
                  show: true,
                  position: "start",
                  formatter: "Top 4",
                  color: palette.emeraldText,
                  fontFamily: CHART_FONT_SANS,
                  fontSize: 12,
                  fontWeight: 700,
                  distance: 8,
                },
              },
              {
                xAxis: 17.5,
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
                  fontSize: 12,
                  fontWeight: 700,
                  distance: 8,
                },
              },
            ],
          },
        },
      ],
    };
  }, [teamsOrdered, probMap, playedMap, activeClub, theme, isExpert, palette, useShortLabels]);

  const mobileBarOption = useMemo<EChartsOption | null>(() => {
    if (!activeClub || probMap.size === 0) return null;

    const played = playedMap.get(activeClub) ?? 0;
    const probs = Array.from({ length: 20 }, (_, idx) => {
      const rank = idx + 1;
      return probMap.get(`${activeClub}::${rank}`) ?? 0;
    });

    const maxPct = Math.max(
      15,
      Math.ceil((Math.max(...probs, 0.05) * 100) / 5) * 5 + 5,
    );

    const barData = probs.map((prob, idx) => {
      const rank = idx + 1;
      const pct = Number((prob * 100).toFixed(1));
      const color =
        rank <= 4
          ? palette.emerald
          : rank >= 18
            ? palette.rose
            : palette.sky;
      return {
        value: pct,
        rawProb: prob,
        itemStyle: {
          color,
          borderRadius: [3, 3, 0, 0],
        },
        label: {
          show: prob >= 0.03,
          position: "top" as const,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          color: palette.textSecondary,
          formatter: () => formatSimPct(prob, played),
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
          const rank = idx + 1;
          const prob = probs[idx] ?? 0;
          const zoneLabel =
            rank === 1
              ? "Vô địch"
              : rank <= 4
                ? "Top 4 (UCL)"
                : rank >= 18
                  ? "Nhóm xuống hạng"
                  : "Giữa bảng";
          return `
            <div style="font-weight:700;margin-bottom:3px">${escapeHtml(activeClub)}</div>
            <div>Hạng cuối mùa: <strong style="font-family:${CHART_FONT_MONO}">#${rank}</strong> <span style="color:${palette.textMuted}">(${escapeHtml(zoneLabel)})</span></div>
            <div>Xác suất: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatSimPct(prob, played))}</strong></div>
          `;
        },
      },
      grid: { top: 28, left: 42, right: 12, bottom: 52 },
      xAxis: {
        type: "category",
        data: RANKS,
        name: "Hạng cuối mùa (1 → 20)",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 12,
          fontFamily: CHART_FONT_SANS,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        axisTick: { show: false },
        axisLabel: {
          interval: 1,
          hideOverlap: true,
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: Math.min(100, maxPct),
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          formatter: (v: number) => `${v}%`,
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      series: [
        {
          name: "Xác suất hạng",
          type: "bar",
          barMaxWidth: 14,
          data: barData,
        },
      ],
    };
  }, [activeClub, probMap, playedMap, theme, palette]);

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
    return embedded ? (
      <div className="p-5">
        <LoadingSkeleton variant="overview" />
      </div>
    ) : (
      <LoadingSkeleton variant="overview" />
    );
  }

  if (error) {
    const errNode = (
      <ErrorBanner
        title="Không thể tải ma trận xác suất thứ hạng"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
    return embedded ? <div className="p-5">{errNode}</div> : errNode;
  }

  if (!data || !data.available || !option) {
    const emptyNode = (
      <EmptyState
        title="Chưa có ma trận xác suất thứ hạng 20×20"
        description={
          isExpert
            ? "Kiểm tra file season_rank_probs.csv hoặc trạng thái dữ liệu tại tab Chất lượng dữ liệu."
            : "Chưa có dữ liệu ma trận xác suất. Kiểm tra trạng thái dữ liệu tại tab Chất lượng dữ liệu."
        }
        onReset={() => openDataQuality()}
        resetLabel="Mở tab Chất lượng dữ liệu"
      />
    );
    return embedded ? emptyNode : <div className="dash-card">{emptyNode}</div>;
  }

  const content = (
    <>
      {!embedded ? (
        <div className="dash-card-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Grid3x3 size={16} className="text-info-mark shrink-0" />
              <h3 className="dash-card-title">Bản đồ nhiệt xác suất thứ hạng 20 × 20</h3>
              {data.readiness_verdict ? (
                <button
                  type="button"
                  onClick={() => openDataQuality()}
                  className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1 cursor-pointer group"
                >
                  <Badge tone={getReadinessTone(data.readiness_verdict)} size="sm">
                    {formatReadinessLabel(data.readiness_verdict, isExpert)}
                    <ArrowUpRight size={12} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                  </Badge>
                </button>
              ) : null}
            </div>
            <p className="dash-card-subtitle mt-0.5 max-w-[68ch]">
              Phân phối xác suất kết thúc ở từng vị trí từ hạng 1 đến 20 (sắp theo điểm kỳ vọng). Đường đứt nét ngăn vùng Top 4 &amp; Xuống hạng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            <Badge tone="positive" size="sm">
              Top 4 (1–4)
            </Badge>
            <Badge tone="negative" size="sm">
              Xuống hạng (18–20)
            </Badge>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-subtle/30 px-4 sm:px-5 py-2.5 text-xs text-ink-muted">
          <p className="max-w-[68ch]">
            Phân phối xác suất kết thúc ở từng vị trí từ hạng 1 đến 20 (sắp theo điểm kỳ vọng). Đường đứt nét ngăn vùng Top 4 &amp; Xuống hạng.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="positive" size="sm">
              Top 4 (1–4)
            </Badge>
            <Badge tone="negative" size="sm">
              Xuống hạng (18–20)
            </Badge>
          </div>
        </div>
      )}

      {isMobile ? (
        <div className="p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!showFullMatrix ? (
              <select
                aria-label="Chọn CLB xem phân phối 20 hạng"
                value={activeClub}
                onChange={(e) => onSelectClub(e.target.value)}
                className="min-h-[44px] rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-positive-mark cursor-pointer"
              >
                {teamsOrdered.map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-ink-muted">
                Vuốt ngang để xem đủ 20 hạng (dùng mã CLB 3 chữ)
              </span>
            )}

            <button
              type="button"
              onClick={() => setShowFullMatrix((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
            >
              {showFullMatrix ? (
                <>
                  <BarChart3 size={14} />
                  Biểu đồ cột {getClubVisual(activeClub).clubId}
                </>
              ) : (
                <>
                  <Grid3x3 size={14} />
                  Xem ma trận đầy đủ 20×20
                </>
              )}
            </button>
          </div>

          {!showFullMatrix && mobileBarOption ? (
            <EChartBase
              option={mobileBarOption}
              height={320}
              ariaLabel={`Biểu đồ phân phối xác suất 20 thứ hạng cuối mùa của ${activeClub}`}
            />
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[680px]">
                <EChartBase
                  option={option}
                  height={620}
                  onEvents={chartEvents}
                  ariaLabel="Heatmap xác suất thứ hạng cuối mùa 20 câu lạc bộ Ngoại Hạng Anh"
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          role="region"
          tabIndex={0}
          aria-label={`Bản đồ nhiệt xác suất thứ hạng 20 × 20. Đang chọn ${activeClub}, hạng #${focusedRank}. Dùng phím mũi tên để duyệt CLB và thứ hạng.`}
          onKeyDown={(e) => {
            if (!teamsOrdered.length) return;
            const curTeamIdx = Math.max(0, teamsOrdered.indexOf(activeClub));
            let nextTeamIdx = curTeamIdx;
            let nextRank = focusedRank;
            if (e.key === "ArrowDown") {
              nextTeamIdx = Math.min(teamsOrdered.length - 1, curTeamIdx + 1);
            } else if (e.key === "ArrowUp") {
              nextTeamIdx = Math.max(0, curTeamIdx - 1);
            } else if (e.key === "ArrowRight") {
              nextRank = Math.min(20, focusedRank + 1);
            } else if (e.key === "ArrowLeft") {
              nextRank = Math.max(1, focusedRank - 1);
            } else {
              return;
            }
            e.preventDefault();
            const nextTeam = teamsOrdered[nextTeamIdx]!;
            if (nextTeam !== activeClub) onSelectClub(nextTeam);
            setFocusedRank(nextRank);
            const dataIdx = nextTeamIdx * 20 + (nextRank - 1);
            chartInstanceRef.current?.dispatchAction({
              type: "showTip",
              seriesIndex: 0,
              dataIndex: dataIdx,
            });
          }}
          onBlur={() => {
            chartInstanceRef.current?.dispatchAction({ type: "hideTip" });
          }}
          className="p-4 sm:p-5 rounded-b-xl focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-positive-mark"
        >
          <EChartBase
            option={option}
            height={620}
            onReady={(inst) => {
              chartInstanceRef.current = inst;
            }}
            onEvents={chartEvents}
            ariaLabel="Heatmap xác suất thứ hạng cuối mùa 20 câu lạc bộ Ngoại Hạng Anh"
          />
          <p className="sr-only" aria-live="polite">
            {activeClub} — Hạng #{focusedRank}:{" "}
            {formatSimPct(
              probMap.get(`${activeClub}::${focusedRank}`) ?? 0,
              playedMap.get(activeClub) ?? 0,
            )}
          </p>
        </div>
      )}
    </>
  );

  return embedded ? content : <div className="dash-card">{content}</div>;
}
