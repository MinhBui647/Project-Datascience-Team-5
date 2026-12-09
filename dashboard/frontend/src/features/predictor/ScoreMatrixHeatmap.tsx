"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ECharts, EChartsOption } from "echarts";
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
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ScorelineProb } from "@/types/forecast";

const DARK_HEATMAP_STOPS = ["#131C28", "#0F3B36", "#065F46", "#10B981", "#34D399"] as const;
const LIGHT_HEATMAP_STOPS = ["#F1F5F9", "#A7F3D0", "#34D399", "#047857", "#065F46"] as const;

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
  const chartRef = useRef<ECharts | null>(null);
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const { option, cells } = useMemo<{
    option: EChartsOption;
    cells: Array<{ a: number; h: number; pct: number }>;
  }>(() => {
    let maxProb = 0.01;
    const rawCells: Array<{ a: number; h: number; pct: number }> = [];
    for (let h = 0; h < 7; h++) {
      const row = matrix[h] ?? [];
      for (let a = 0; a < 7; a++) {
        const pct = Number(((row[a] ?? 0) * 100).toFixed(2));
        if (pct > maxProb) maxProb = pct;
        rawCells.push({ a, h, pct });
      }
    }

    const visualMax = Math.max(0.1, Math.ceil(maxProb * 10) / 10);
    const stops = theme === "dark" ? DARK_HEATMAP_STOPS : LIGHT_HEATMAP_STOPS;

    const data = rawCells.map(({ a, h, pct }) => {
      const cellHex = interpolateHex(stops, visualMax > 0 ? pct / visualMax : 0);
      return {
        value: [a, h, pct],
        label: {
          color: getReadableTextOnBg(cellHex, theme),
        },
      };
    });

    const goals = ["0", "1", "2", "3", "4", "5", "6"];
    return {
      cells: rawCells,
      option: {
        tooltip: {
          ...getLabTooltipStyle(theme),
          position: getSmartTooltipPosition(16) as unknown as NonNullable<
            Exclude<EChartsOption["tooltip"], unknown[] | undefined>
          >["position"],
          formatter: (params: unknown) => {
            const p = params as { value?: [number, number, number] };
            if (!p.value) return "";
            const [awayG, homeG, pct] = p.value;
            return `<div style="font-weight:600;margin-bottom:3px">${escapeHtml(homeTeam)} ${homeG} – ${awayG} ${escapeHtml(awayTeam)}</div>
                  <div>Khả năng xảy ra: <strong style="font-family:${CHART_FONT_MONO}">${pct.toFixed(1)}%</strong></div>`;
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
          nameTextStyle: { color: palette.textMuted, fontSize: 12, fontFamily: CHART_FONT_SANS },
          axisLabel: { color: palette.textSecondary, fontSize: 12, fontFamily: CHART_FONT_MONO },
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
          nameTextStyle: { color: palette.textMuted, fontSize: 12, fontFamily: CHART_FONT_SANS },
          axisLabel: { color: palette.textSecondary, fontSize: 12, fontFamily: CHART_FONT_MONO },
          splitArea: { show: false },
        },
        visualMap: {
          min: 0,
          max: visualMax,
          show: true,
          orient: "horizontal",
          left: "center",
          bottom: 2,
          itemWidth: 11,
          itemHeight: 110,
          text: ["Cao", "Thấp"],
          textStyle: { color: palette.textMuted, fontSize: 12, fontFamily: CHART_FONT_SANS },
          inRange: {
            color: [...stops],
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
              fontSize: 12,
            },
            itemStyle: {
              borderColor: palette.surface,
              borderWidth: 2,
              borderRadius: 4,
            },
          },
        ],
      },
    };
  }, [matrix, homeTeam, awayTeam, theme, palette]);

  const topScoresBlock = (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
        Top 6 tỷ số khả dĩ nhất
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {topScores.slice(0, 6).map((s, idx) => {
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
          const inGrid =
            s.home_goals >= 0 &&
            s.home_goals < 7 &&
            s.away_goals >= 0 &&
            s.away_goals < 7;
          const cellIndex = s.home_goals * 7 + s.away_goals;
          const showCellTip = () => {
            if (!inGrid) return;
            chartRef.current?.dispatchAction({
              type: "showTip",
              seriesIndex: 0,
              dataIndex: cellIndex,
            });
          };
          return (
            <button
              key={s.score}
              type="button"
              onClick={showCellTip}
              onFocus={showCellTip}
              onBlur={() => chartRef.current?.dispatchAction({ type: "hideTip" })}
              aria-label={`Tỷ số ${s.score} (${outcomeLabel}): ${(s.probability * 100).toFixed(1)}%`}
              className={`min-h-[44px] md:min-h-[28px] w-full rounded-lg border px-2.5 py-2 text-center transition-colors cursor-pointer ${
                idx === 0
                  ? "border-positive-border bg-positive-bg"
                  : "border-hairline bg-subtle hover:border-hairline-strong"
              }`}
            >
              <div className="font-mono text-sm font-bold text-ink">{s.score}</div>
              <div
                className={`font-mono text-xs mt-0.5 ${
                  idx === 0 ? "text-positive-ink font-semibold" : "text-ink-muted"
                }`}
              >
                <span className="sr-only"> · </span>
                {(s.probability * 100).toFixed(1)}%
              </div>
              <span
                className={`inline-block mt-1 rounded border px-1.5 py-px text-xs font-semibold ${outcomeCls}`}
              >
                {outcomeLabel}
              </span>
            </button>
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
        <div className="relative">
          <EChartBase
            option={option}
            height={320}
            onReady={(instance) => {
              chartRef.current = instance;
            }}
            ariaLabel="Bản đồ xác suất tỷ số 7x7"
          />
          <div
            role="grid"
            aria-label={`Điều hướng bàn phím ma trận tỷ số ${homeTeam} vs ${awayTeam}`}
            className="pointer-events-none absolute grid grid-cols-7 grid-rows-7"
            style={{ top: 18, left: 52, right: 20, bottom: 72 }}
          >
            {cells.map((c, idx) => (
              <div
                key={`${c.h}-${c.a}`}
                role="gridcell"
                tabIndex={isDesktop ? 0 : -1}
                aria-label={`Tỷ số ${homeTeam} ${c.h} – ${c.a} ${awayTeam}: ${c.pct.toFixed(1)}%`}
                onFocus={() =>
                  chartRef.current?.dispatchAction({
                    type: "showTip",
                    seriesIndex: 0,
                    dataIndex: idx,
                  })
                }
                onBlur={() => chartRef.current?.dispatchAction({ type: "hideTip" })}
                className="pointer-events-none rounded-[4px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 focus-visible:outline-offset-[-2px]"
              />
            ))}
          </div>
        </div>
        {isExpert ? topScoresBlock : null}
      </div>
    </div>
  );
}
