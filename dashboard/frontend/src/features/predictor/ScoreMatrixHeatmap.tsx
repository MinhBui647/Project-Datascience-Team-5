"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getHeatmapLabelColor,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ScorelineProb } from "@/types/forecast";

interface ScoreMatrixHeatmapProps {
  matrix: number[][];
  topScores: ScorelineProb[];
  homeTeam: string;
  awayTeam: string;
  rho?: number;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}

export function ScoreMatrixHeatmap({
  matrix,
  topScores,
  homeTeam,
  awayTeam,
  rho,
  theme,
  audienceMode,
}: ScoreMatrixHeatmapProps) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";

  const option = useMemo<EChartsOption>(() => {
    let maxProb = 0.01;
    const rawCells: Array<{ a: number; h: number; pct: number }> = [];
    for (let h = 0; h < matrix.length; h++) {
      const row = matrix[h] ?? [];
      for (let a = 0; a < row.length; a++) {
        const pct = Number(((row[a] ?? 0) * 100).toFixed(2));
        if (pct > maxProb) maxProb = pct;
        rawCells.push({ a, h, pct });
      }
    }

    const data = rawCells.map(({ a, h, pct }) => ({
      value: [a, h, pct],
      label: {
        color: getHeatmapLabelColor(pct / maxProb, theme),
      },
    }));

    const goals = ["0", "1", "2", "3", "4", "5", "6"];
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: "top",
        formatter: (params: unknown) => {
          const p = params as { value?: [number, number, number] };
          if (!p.value) return "";
          const [awayG, homeG, pct] = p.value;
          return `<div style="font-weight:600;margin-bottom:3px">${escapeHtml(homeTeam)} ${homeG} – ${awayG} ${escapeHtml(awayTeam)}</div>
                  <div>Khả năng xảy ra: <strong style="font-family:${CHART_FONT_MONO}">${pct.toFixed(2)}%</strong></div>`;
        },
      },
      grid: { top: 18, left: 52, right: 20, bottom: 72 },
      xAxis: {
        type: "category",
        data: goals,
        name: `Bàn ${awayTeam} (Khách)`,
        nameLocation: "middle",
        nameGap: 26,
        axisLine: { show: false },
        axisTick: { show: false },
        nameTextStyle: { color: palette.textMuted, fontSize: 11, fontFamily: CHART_FONT_SANS },
        axisLabel: { color: palette.textSecondary, fontFamily: CHART_FONT_MONO },
        splitArea: { show: false },
      },
      yAxis: {
        type: "category",
        data: goals,
        inverse: true,
        name: `Bàn ${homeTeam} (Nhà)`,
        nameLocation: "middle",
        nameGap: 34,
        axisLine: { show: false },
        axisTick: { show: false },
        nameTextStyle: { color: palette.textMuted, fontSize: 11, fontFamily: CHART_FONT_SANS },
        axisLabel: { color: palette.textSecondary, fontFamily: CHART_FONT_MONO },
        splitArea: { show: false },
      },
      visualMap: {
        min: 0,
        max: Math.max(0.1, Math.ceil(maxProb * 10) / 10),
        show: true,
        orient: "horizontal",
        left: "center",
        bottom: 2,
        itemWidth: 11,
        itemHeight: 110,
        text: ["Cao", "Thấp"],
        textStyle: { color: palette.textMuted, fontSize: 10.5, fontFamily: CHART_FONT_SANS },
        inRange: {
          color:
            theme === "dark"
              ? ["#131C28", "#0F3B36", "#0D7A65", "#10B981", "#34D399"]
              : ["#F1F5F9", "#A7F3D0", "#34D399", "#059669", "#065F46"],
        },
      },
      series: [
        {
          name: "Xác suất tỷ số",
          type: "heatmap",
          data,
          label: {
            show: true,
            formatter: (params: unknown) => {
              const p = params as { value?: [number, number, number] };
              const v = p.value?.[2] ?? 0;
              return v >= 0.4 ? `${v.toFixed(1)}%` : "";
            },
            fontFamily: CHART_FONT_MONO,
            fontSize: 10.5,
          },
          itemStyle: {
            borderColor: palette.surface,
            borderWidth: 2,
            borderRadius: 4,
          },
        },
      ],
    };
  }, [matrix, homeTeam, awayTeam, theme, palette]);

  const topScoresBlock = (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2">
        Top 6 tỷ số khả dĩ nhất
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {topScores.map((s, idx) => {
          const outcomeLabel =
            s.home_goals > s.away_goals
              ? "Chủ"
              : s.home_goals === s.away_goals
                ? "Hòa"
                : "Khách";
          const outcomeCls =
            s.home_goals > s.away_goals
              ? "border-positive-border bg-positive-bg text-positive-ink"
              : s.home_goals === s.away_goals
                ? "border-warning-border bg-warning-bg text-warning-ink"
                : "border-info-border bg-info-bg text-info-ink";
          return (
            <div
              key={s.score}
              className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                idx === 0
                  ? "border-positive-border bg-positive-bg"
                  : "border-hairline bg-subtle"
              }`}
            >
              <div className="font-mono text-sm font-bold text-ink">{s.score}</div>
              <div
                className={`font-mono text-xs mt-0.5 ${
                  idx === 0 ? "text-positive-ink font-semibold" : "text-ink-muted"
                }`}
              >
                {(s.probability * 100).toFixed(1)}%
              </div>
              <span
                className={`inline-block mt-1 rounded border px-1.5 py-px text-[10px] font-semibold ${outcomeCls}`}
              >
                {outcomeLabel}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? "Ma trận xác suất tỷ số Dixon–Coles (7×7)"
                : "Kịch bản tỷ số & Bản đồ xác suất"}
            </span>
            <TermHelp term="score_matrix" />
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? `Phân phối Poisson kép hiệu chỉnh tỷ số thấp (ρ = ${(rho ?? -0.0351).toFixed(4)})`
              : "Ô màu càng đậm, kịch bản tỷ số đó càng dễ xảy ra trong thực tế"}
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        {!isExpert ? topScoresBlock : null}
        <EChartBase
          option={option}
          height={320}
          ariaLabel="Bản đồ xác suất tỷ số 7x7"
        />
        {isExpert ? topScoresBlock : null}
      </div>
    </div>
  );
}
