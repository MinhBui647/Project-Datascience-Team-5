"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { DisciplinePanel } from "@/features/tv6/DisciplinePanel";
import { H2HPanel } from "@/features/tv6/H2HPanel";
import { HalftimePanel } from "@/features/tv6/HalftimePanel";
import type { ThemeMode } from "@/stores/useDashboardStore";
import type { H2HSummary } from "@/types/forecast";
import type { Tv6PrematchResponse } from "@/types/tv6";

export interface H2HTimelineAccordionProps {
  homeTeam: string;
  awayTeam: string;
  homeShort: string;
  h2h?: H2HSummary;
  prematchData?: Tv6PrematchResponse;
  prematchLoading?: boolean;
  prematchError?: Error | null;
  onRetryPrematch?: () => void;
  theme: ThemeMode;
}

export function H2HTimelineAccordion({
  homeTeam,
  awayTeam,
  homeShort,
  h2h,
  prematchData,
  prematchLoading = false,
  prematchError = null,
  onRetryPrematch,
  theme,
}: H2HTimelineAccordionProps) {
  const palette = getLabPalette(theme);
  const h2hTimeline = useMemo(() => h2h?.timeline ?? [], [h2h?.timeline]);

  const timelineOption = useMemo<EChartsOption | null>(() => {
    if (!h2hTimeline.length) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as unknown as NonNullable<
          Exclude<EChartsOption["tooltip"], unknown[] | undefined>
        >["position"],
        trigger: "axis",
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const pt = h2hTimeline[idx];
          if (!pt) return "";
          const gdTxt = pt.gd_home > 0 ? `+${pt.gd_home}` : `${pt.gd_home}`;
          return `<div>
            <div style="font-weight:700;margin-bottom:2px">${escapeHtml(pt.date)} (${escapeHtml(pt.season)})</div>
            <div>${escapeHtml(pt.home_team)} <b>${pt.home_goals}–${pt.away_goals}</b> ${escapeHtml(pt.away_team)}</div>
            <div style="opacity:0.85;margin-top:2px">Hiệu số (${escapeHtml(homeShort)}): <b>${gdTxt}</b></div>
          </div>`;
        },
      },
      grid: { top: 18, left: 36, right: 12, bottom: 28 },
      xAxis: {
        type: "category",
        data: h2hTimeline.map((p) => p.date.slice(0, 4)),
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          interval: Math.max(0, Math.floor(h2hTimeline.length / 5) - 1),
        },
        axisTick: { show: false },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: `Hiệu số (${homeShort})`,
          type: "bar",
          barMaxWidth: 14,
          data: h2hTimeline.map((p) => ({
            value: p.gd_home,
            itemStyle: {
              color:
                p.gd_home > 0
                  ? palette.emerald
                  : p.gd_home < 0
                    ? palette.violet
                    : palette.amber,
              borderRadius: p.gd_home >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
            },
          })),
        },
        {
          name: "Hòa",
          type: "scatter",
          symbolSize: 9,
          z: 5,
          itemStyle: {
            color: palette.amber,
            borderColor: palette.surface,
            borderWidth: 1.5,
          },
          data: h2hTimeline.map((p) => (p.gd_home === 0 ? 0 : null)),
        },
      ],
    };
  }, [h2hTimeline, theme, palette, homeShort]);

  return (
    <div className="space-y-5">
      {prematchError ? (
        <ErrorBanner
          title="Không tải được dữ liệu đối đầu & diễn biến theo hiệp"
          message={prematchError.message || "Lỗi kết nối máy chủ."}
          onRetry={onRetryPrematch}
        />
      ) : prematchLoading && !prematchData ? (
        <LoadingSkeleton variant="cards" rows={2} />
      ) : prematchData ? (
        <>
          <H2HPanel
            data={prematchData.h2h}
            theme={theme}
            home={prematchData.match.home_team}
            away={prematchData.match.away_team}
          />

          {h2hTimeline.length > 0 && timelineOption ? (
            <div className="dash-card">
              <div className="dash-card-header">
                <div>
                  <h4 className="dash-card-title">
                    Diễn biến hiệu số đối đầu ({h2hTimeline.length} trận · góc nhìn {homeShort})
                  </h4>
                  <p className="dash-card-subtitle">
                    Cột xanh: {homeTeam} thắng · Cột tím: {awayTeam} thắng · Vàng: Hòa
                  </p>
                </div>
              </div>
              <div className="dash-card-body">
                <EChartBase
                  option={timelineOption}
                  height={180}
                  ariaLabel={`Diễn biến hiệu số đối đầu giữa ${homeTeam} và ${awayTeam}`}
                />
              </div>
            </div>
          ) : null}

          <HalftimePanel data={prematchData.halftime} theme={theme} />
          <DisciplinePanel data={prematchData.discipline} theme={theme} />
        </>
      ) : null}
    </div>
  );
}
