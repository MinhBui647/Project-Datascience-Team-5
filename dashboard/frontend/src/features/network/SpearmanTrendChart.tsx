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
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { SeasonStoryRow } from "@/types/forecast";

export function SpearmanTrendChart({
  seasons,
  spearmanMean,
  theme,
  audienceMode,
}: {
  seasons: SeasonStoryRow[];
  spearmanMean: number;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const rows = useMemo(() => seasons.filter((s) => s.spearman !== null && Number.isFinite(s.spearman)), [seasons]);

  const axisMin = Math.max(-1, Math.floor(Math.min(0.7, ...rows.map((s) => s.spearman!), ...(Number.isFinite(spearmanMean) ? [spearmanMean] : [])) * 10) / 10);

  const full = rows.filter((s) => s.status === "full");
  const worst = full.reduce<SeasonStoryRow | null>(
    (acc, s) => (acc === null || (s.spearman ?? 1) < (acc.spearman ?? 1) ? s : acc),
    null,
  );
  const best = full.reduce<SeasonStoryRow | null>(
    (acc, s) => (acc === null || (s.spearman ?? 0) > (acc.spearman ?? 0) ? s : acc),
    null,
  );
  const current = rows.find((s) => s.status === "in_progress");

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as unknown as (
          point: [number, number],
          params: unknown,
          dom: unknown,
          rect: unknown,
          size: { contentSize: [number, number]; viewSize: [number, number] },
        ) => [number, number],
        trigger: "axis",
        formatter: (params: unknown) => {
          const p = (params as Array<{ dataIndex: number }>)[0];
          const r = p ? rows[p.dataIndex] : undefined;
          if (!r) return "";
          const note =
            r.status === "in_progress" ? " · mùa đang diễn ra" : r.status === "partial_source" ? " · nguồn thiếu trận" : "";
          return `<div style="font-weight:700">${escapeHtml(r.season)}</div><div>${isExpert ? "Spearman" : "Mức tương đồng thứ hạng"}: <b>${(r.spearman ?? 0).toFixed(3)}</b>${note}</div>`;
        },
      },
      grid: { top: 24, left: 48, right: 24, bottom: 48 },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.season.slice(2)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: palette.hairline } },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12, rotate: 60 },
      },
      yAxis: {
        type: "value",
        min: axisMin,
        max: 1,
        splitNumber: 3,
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          type: "line",
          data: rows.map((r) => ({
            value: r.spearman,
            itemStyle: {
              color:
                r.status === "in_progress" ? palette.violet : r.status === "partial_source" ? palette.amber : palette.sky,
            },
          })),
          lineStyle: { color: palette.sky, width: 2 },
          symbolSize: 7,
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: palette.textMuted, type: "dashed" },
            label: {
              formatter: `TB ${spearmanMean.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
              color: palette.textSecondary,
              fontSize: 12,
              position: "insideEndTop",
            },
            data: [{ yAxis: spearmanMean }],
          },
        },
      ],
    }),
    [rows, theme, palette, isExpert, spearmanMean, axisMin],
  );

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Mức độ khớp giữa mạng lưới và bảng xếp hạng qua từng mùa</h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? "Spearman giữa hạng PageRank mùa và hạng điểm"
              : "Mức tương đồng thứ hạng (thang −1–1, 1 là trùng khớp hoàn toàn)"}
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-3">
        <EChartBase option={option} height={220} ariaLabel="Độ khớp thứ hạng qua các mùa" />
        <p className="text-xs text-ink-secondary leading-relaxed max-w-[68ch]">
          Tất cả mùa đủ trận có độ khớp cao
          {worst && best
            ? ` (${worst.season}: ${(worst.spearman ?? 0).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} – ${best.season}: ${(best.spearman ?? 0).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`
            : ""}
          .{" "}
          {current
            ? `Mùa ${current.season} mới đá ${current.max_played} vòng nên đạt ${(current.spearman ?? 0).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`
            : ""}
        </p>
      </div>
    </div>
  );
}
