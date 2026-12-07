"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NetworkNode } from "@/types/forecast";

type Mode = "alltime" | "per_season";
const TOP_N = 10;

/** Spearman rank correlation with average ranks for ties. */
function spearman(xs: number[], ys: number[]): number {
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(v.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1]![0] === idx[i]![0]) j++;
      for (let k = i; k <= j; k++) r[idx[k]![1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs);
  const ry = rank(ys);
  const n = xs.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (rx[i]! - mx) * (ry[i]! - my);
    dx += (rx[i]! - mx) ** 2;
    dy += (ry[i]! - my) ** 2;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : 0;
}

export function TopPageRankChart({
  nodes,
  theme,
  audienceMode,
}: {
  nodes: NetworkNode[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [mode, setMode] = useState<Mode>("alltime");

  const tenureCorr = useMemo(
    () =>
      spearman(
        nodes.map((n) => n.pagerank_alltime),
        nodes.map((n) => n.seasons_in_league),
      ),
    [nodes],
  );

  const top = useMemo(() => {
    const key = mode === "alltime" ? "pagerank_alltime" : "mean_season_pagerank";
    return [...nodes].sort((a, b) => b[key] - a[key]).slice(0, TOP_N);
  }, [nodes, mode]);

  const allTimeTop = useMemo(
    () => new Set([...nodes].sort((a, b) => b.pagerank_alltime - a.pagerank_alltime).slice(0, TOP_N).map((n) => n.club_id)),
    [nodes],
  );
  const newcomers = mode === "per_season" ? top.filter((n) => !allTimeTop.has(n.club_id)) : [];

  const option = useMemo<EChartsOption>(() => {
    const rows = [...top].reverse();
    return {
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
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const p = (params as Array<{ dataIndex: number }>)[0];
          const n = p ? rows[p.dataIndex] : undefined;
          if (!n) return "";
          return `<div style="font-weight:700">${escapeHtml(n.team)}</div>
            <div>${isExpert ? "PageRank toàn giai đoạn" : "Chỉ số vị thế mạng lưới (cả giai đoạn)"}: <b>${n.pagerank_alltime.toFixed(2)}</b></div>
            <div>${isExpert ? "PageRank trung bình mỗi mùa" : "Trung bình mỗi mùa"}: <b>${n.mean_season_pagerank.toFixed(3)}</b></div>
            <div>${n.seasons_in_league} mùa · ${n.strength_matches} trận</div>`;
        },
      },
      grid: { top: 24, left: 140, right: 48, bottom: 24 },
      xAxis: {
        type: "value",
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: rows.map((n) => n.team),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: palette.textSecondary, fontSize: 12 },
      },
      series: [
        {
          type: "bar",
          barWidth: "60%",
          data: rows.map((n) => ({
            value: mode === "alltime" ? n.pagerank_alltime : n.mean_season_pagerank,
            itemStyle: {
              color: mode === "per_season" && !allTimeTop.has(n.club_id) ? palette.amber : palette.violet,
              borderRadius: [0, 3, 3, 0],
            },
          })),
          label: {
            show: true,
            position: "right",
            color: palette.textSecondary,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            // Per-season means sit close together (several clubs ~1.20), so show 3 decimals there
            formatter: (p: unknown) => Number((p as { value: number }).value).toFixed(mode === "per_season" ? 3 : 2),
          },
          markLine:
            mode === "per_season"
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: palette.textMuted, type: "dashed" },
                  label: { formatter: "Trung bình = 1", color: palette.textSecondary, fontSize: 12 },
                  data: [{ xAxis: 1 }],
                }
              : undefined,
        },
      ],
    };
  }, [top, mode, theme, palette, isExpert, allTimeTop]);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            Top {TOP_N} {isExpert ? "PageRank" : "chỉ số vị thế mạng lưới"}
          </h3>
          <p className="dash-card-subtitle">1 là mức trung bình của một CLB</p>
        </div>
        <SegmentedControl<Mode>
          ariaLabel="Chọn cách tính"
          value={mode}
          onChange={setMode}
          options={[
            { value: "alltime", label: "Cả giai đoạn" },
            { value: "per_season", label: "Trung bình mỗi mùa" },
          ]}
        />
      </div>
      <div className="dash-card-body space-y-3">
        <EChartBase option={option} height={320} ariaLabel="Top CLB theo sức mạnh mạng lưới" />
        <p className="text-xs text-ink-secondary leading-relaxed max-w-[68ch]">
          {mode === "alltime" ? (
            <>
              Thứ hạng cả giai đoạn gắn sát số mùa tham dự
              {isExpert ? ` (Spearman ${tenureCorr.toLocaleString("vi-VN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })})` : ""}, phản ánh thâm niên dự giải nhiều hơn sức mạnh. Chọn <strong className="text-ink">Trung bình mỗi mùa</strong> để so sánh công bằng hơn.
            </>
          ) : (
            <>
              Khi tính trung bình theo từng mùa tham dự, các CLB lớn vẫn dẫn đầu nhưng mức chênh lệch so với trung bình nhỏ hơn đáng kể
              {newcomers.length > 0
                ? `; đồng thời ${newcomers.map((n) => `${n.team} (${n.seasons_in_league} mùa)`).join(", ")} xuất hiện trong top ${TOP_N} (màu cam) dù tham dự ít mùa hơn`
                : ""}
              .
            </>
          )}
        </p>
      </div>
    </div>
  );
}
