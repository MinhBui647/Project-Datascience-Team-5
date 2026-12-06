"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type {
  GoalAverageComparison,
  RollingAccuracyPoint,
} from "@/types/forecast";

export function RollingGoalsPanel({
  rollingAccuracy,
  goalAverages,
  nTest,
  theme,
  audienceMode,
  mode = "both",
}: {
  rollingAccuracy?: RollingAccuracyPoint[];
  goalAverages?: GoalAverageComparison | null;
  nTest?: number;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  mode?: "both" | "rolling-only" | "goals-only";
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";

  const rollingOption = useMemo<EChartsOption | null>(() => {
    if (!rollingAccuracy?.length) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        valueFormatter: (val) =>
          typeof val === "number" ? `${(val * 100).toFixed(1)}%` : String(val),
      },
      grid: { top: 28, left: 52, right: 16, bottom: 34 },
      xAxis: {
        type: "category",
        data: rollingAccuracy.map((p) => p.date),
        axisLabel: {
          interval: Math.max(0, Math.floor(rollingAccuracy.length / 6) - 1),
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          formatter: (val: string) => val.slice(0, 7),
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 1,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          formatter: (v: number) => `${Math.round(v * 100)}%`,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: "Độ chính xác trượt 38 trận",
          type: "line",
          showSymbol: false,
          lineStyle: { width: 2.2, color: palette.emerald },
          itemStyle: { color: palette.emerald },
          areaStyle: { color: "rgba(16, 185, 129, 0.10)" },
          data: rollingAccuracy.map((p) => p.rolling_acc),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: {
              type: "dashed",
              color: palette.borderStrong,
              width: 1.2,
            },
            label: {
              formatter: "Ngẫu nhiên (33.3%)",
              position: "insideEndTop",
              color: palette.textMuted,
              fontSize: 12,
            },
            data: [{ yAxis: 1 / 3 }],
          },
        },
      ],
    };
  }, [rollingAccuracy, theme, palette]);

  const goalsOption = useMemo<EChartsOption | null>(() => {
    if (!goalAverages) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 54, left: 52, right: 16, bottom: 28 },
      xAxis: {
        type: "category",
        data: ["Đội nhà", "Đội khách"],
        axisLabel: { color: palette.textSecondary, fontSize: 12 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: (value: { max: number }) =>
          Number((Math.max(value.max, 0.5) * 1.25).toFixed(2)),
        name: "Bàn thắng TB / trận",
        nameGap: 14,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: "Thực tế (TB)",
          type: "bar",
          barMaxWidth: 38,
          itemStyle: { color: palette.emerald, borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: "top",
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            color: palette.textPrimary,
            formatter: (p: unknown) => {
              const v = (p as { value?: number }).value;
              return typeof v === "number" ? v.toFixed(2) : "";
            },
          },
          data: [goalAverages.actual_home_avg, goalAverages.actual_away_avg],
        },
        {
          name: isExpert ? "Dự đoán kỳ vọng (λ TB)" : "Mô hình dự kiến TB",
          type: "bar",
          barMaxWidth: 38,
          itemStyle: { color: palette.violet, borderRadius: [4, 4, 0, 0] },
          label: {
            show: true,
            position: "top",
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            color: palette.textPrimary,
            formatter: (p: unknown) => {
              const v = (p as { value?: number }).value;
              return typeof v === "number" ? v.toFixed(2) : "";
            },
          },
          data: [goalAverages.pred_home_avg, goalAverages.pred_away_avg],
        },
      ],
    };
  }, [goalAverages, theme, palette, isExpert]);

  if (!rollingOption && !goalsOption) return null;

  const homeGoalDiff = goalAverages
    ? goalAverages.pred_home_avg - goalAverages.actual_home_avg
    : 0;
  const awayGoalDiff = goalAverages
    ? goalAverages.pred_away_avg - goalAverages.actual_away_avg
    : 0;
  const maxGoalAbsDiff = Math.max(Math.abs(homeGoalDiff), Math.abs(awayGoalDiff));

  const rollingCard = rollingOption ? (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            Độ chính xác trượt 38 trận (Test)
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? "Theo dõi độ ổn định H/D/A theo cửa sổ trượt 38 trận liên tiếp (~3.8 vòng đấu) so với mốc ngẫu nhiên 33.3%"
              : "Theo dõi độ ổn định trên 38 trận liên tiếp (~3.8 vòng đấu) so với mốc ngẫu nhiên 33.3%"}
          </p>
        </div>
        <Badge tone="neutral">{isExpert ? "Window = 38" : "38 trận gần nhất"}</Badge>
      </div>
      <div className="dash-card-body">
        <EChartBase
          option={rollingOption}
          height={250}
          ariaLabel="Độ chính xác trượt 38 trận trên tập Test"
        />
      </div>
    </div>
  ) : null;

  const goalsCard =
    goalsOption && goalAverages ? (
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Bàn thắng TB: Dự đoán vs Thực tế
            </h3>
            <p className="dash-card-subtitle">
              {isExpert
                ? `Kiểm tra thiên lệch quy mô bàn thắng giữa kỳ vọng của mô hình Poisson và tỷ số thực tế (${nTest ? `${nTest.toLocaleString("vi-VN")} trận Test` : "tập Test"})`
                : `So sánh số bàn thắng trung bình dự kiến của mô hình với tỷ số thực tế (${nTest ? `${nTest.toLocaleString("vi-VN")} trận` : "tập kiểm định"})`}
            </p>
          </div>
          <Badge tone={maxGoalAbsDiff <= 0.08 ? "positive" : "warning"}>
            Nhà {homeGoalDiff >= 0 ? "+" : ""}
            {homeGoalDiff.toFixed(3)} · Khách {awayGoalDiff >= 0 ? "+" : ""}
            {awayGoalDiff.toFixed(3)}
          </Badge>
        </div>
        <div className="dash-card-body">
          <EChartBase
            option={goalsOption}
            height={250}
            ariaLabel="So sánh bàn thắng trung bình dự đoán và thực tế"
          />
        </div>
      </div>
    ) : null;

  if (mode === "rolling-only") return rollingCard;
  if (mode === "goals-only") return goalsCard;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {rollingCard}
      {goalsCard}
    </div>
  );
}
