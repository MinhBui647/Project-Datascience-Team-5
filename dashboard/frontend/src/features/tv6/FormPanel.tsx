"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { TrendingUp } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { getClubVisual } from "@/lib/clubs";
import type { Tv6FormPanel, Tv6TeamForm } from "@/types/tv6";
import { num, RESULT_VI, shortDate, signed, Stat, TeamHeading, Tv6Card, type Tv6Theme, teamColors } from "./tv6Shared";

function TeamFormChart({
  data,
  color,
  theme,
  hasXg,
  yMax,
}: {
  data: Tv6TeamForm;
  color: string;
  theme: Tv6Theme;
  hasXg: boolean;
  yMax: number;
}) {
  const palette = getLabPalette(theme);
  const option = useMemo<EChartsOption>(() => {
    const cats = data.matches.map((m) => `${shortDate(m.date).slice(0, 5)}\n${m.venue === "H" ? "" : "@"}${getClubVisual(m.opponent).clubId}`);
    const series: EChartsOption["series"] = [
      {
        name: "Bàn thắng",
        type: "bar",
        itemStyle: { color },
        stack: "g",
        barWidth: 14,
        data: data.matches.map((m) => ({ value: m.gf, itemStyle: { color, borderRadius: [4, 4, 0, 0] } })),
      },
      {
        name: "Bàn thua",
        type: "bar",
        itemStyle: { color: palette.neutral },
        stack: "g",
        barWidth: 14,
        data: data.matches.map((m) => ({
          value: -m.ga,
          itemStyle: { color: palette.neutral, borderRadius: [0, 0, 4, 4] },
        })),
      },
    ];
    if (hasXg) {
      series.push(
        {
          name: "xG tạo ra",
          type: "scatter",
          symbol: "diamond",
          symbolSize: 10,
          z: 5,
          itemStyle: { color: palette.textPrimary, borderColor: palette.surface, borderWidth: 2 },
          data: data.matches.map((m) => m.xg),
        },
        {
          name: "xG để thủng",
          type: "scatter",
          symbol: "diamond",
          symbolSize: 10,
          z: 5,
          itemStyle: { color: palette.textMuted, borderColor: palette.surface, borderWidth: 2 },
          data: data.matches.map((m) => (m.xga === null ? null : -m.xga)),
        },
      );
    }
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as unknown as NonNullable<
          Exclude<EChartsOption["tooltip"], unknown[] | undefined>
        >["position"],
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const idx = (list[0] as { dataIndex?: number })?.dataIndex;
          const m = typeof idx === "number" ? data.matches[idx] : undefined;
          if (!m) return "";
          const xg =
            hasXg && m.xg !== null
              ? `<div>xG: <b style="font-family:${CHART_FONT_MONO}">${num(m.xg, 2)} – ${num(m.xga, 2)}</b></div>`
              : "";
          return `<div style="font-weight:700;margin-bottom:4px">${escapeHtml(shortDate(m.date))} · ${m.venue === "H" ? "Sân nhà" : "Sân khách"}</div>
            <div>${escapeHtml(data.team)} <b style="font-family:${CHART_FONT_MONO}">${m.gf}–${m.ga}</b> ${escapeHtml(m.opponent)}</div>
            ${xg}<div style="color:${palette.textMuted}">${RESULT_VI[m.result]}</div>`;
        },
      },
      legend: {
        top: 0,
        left: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 32, left: 30, right: 8, bottom: 46 },
      xAxis: {
        type: "category",
        data: cats,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: palette.borderStrong } },
        axisLabel: { color: palette.textMuted, fontSize: 12, interval: 0, lineHeight: 14 },
      },
      yAxis: {
        type: "value",
        min: -yMax,
        max: yMax,
        interval: 1,
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12, formatter: (v: number) => `${Math.abs(v)}` },
        splitLine: { lineStyle: { color: palette.hairline, type: "dashed" } },
      },
      series,
    };
  }, [data, color, theme, hasXg, palette, yMax]);

  return <EChartBase option={option} height={240} ariaLabel={`Bàn thắng, bàn thua và xG 10 trận gần nhất của ${data.team}`} />;
}

function TeamForm({ data, color, theme, hasXg, yMax }: { data: Tv6TeamForm; color: string; theme: Tv6Theme; hasXg: boolean; yMax: number }) {
  const n = data.matches.length;
  return (
    <div className="space-y-3">
      <TeamHeading team={data.team} color={color} />
      <div className="grid grid-cols-3 gap-2">
        <Stat label={`Điểm (${n} trận)`} value={data.points} hint={`${(data.points / Math.max(n, 1)).toFixed(2)} điểm/trận`} />
        <Stat
          label="Bàn thắng so với xG"
          value={hasXg ? signed(data.finishing_delta) : "—"}
          hint={hasXg ? `${data.goals_for} bàn / ${num(data.xg_for)} xG` : `${data.goals_for} bàn thắng`}
        />
        <Stat
          label="Bàn thua so với xGA"
          value={hasXg ? signed(data.defending_delta) : "—"}
          hint={hasXg ? `${data.goals_against} bàn / ${num(data.xg_against)} xGA` : `${data.goals_against} bàn thua`}
        />
      </div>
      <TeamFormChart data={data} color={color} theme={theme} hasXg={hasXg} yMax={yMax} />
      <p className="text-sm text-ink">{data.verdict}</p>
    </div>
  );
}

export function FormPanel({ data, theme }: { data: Tv6FormPanel; theme: Tv6Theme }) {
  const c = teamColors(theme);
  const all = [...(data.home?.matches ?? []), ...(data.away?.matches ?? [])];
  const yMax = Math.max(3, ...all.flatMap((m) => [m.gf, m.ga, m.xg ?? 0, m.xga ?? 0].map((v) => Math.ceil(v))));
  return (
    <Tv6Card
      index="1"
      title="Phong độ thực chất"
      question="Hiệu quả ghi bàn đang vượt hay thấp hơn chất lượng cơ hội (xG), và mức chênh lệch này có bền không?"
      status={data.status}
      icon={<TrendingUp size={15} className="text-positive-ink" />}
    >
      <p className="text-xs text-ink-secondary">
        {data.window} trận gần nhất: cột = bàn thắng/thua; hình thoi = xG/xGA{data.has_xg ? " (Understat, bù FotMob khi thiếu)" : ""}.
      </p>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {data.home ? <TeamForm data={data.home} color={c.home} theme={theme} hasXg={data.has_xg} yMax={yMax} /> : null}
        {data.away ? <TeamForm data={data.away} color={c.away} theme={theme} hasXg={data.has_xg} yMax={yMax} /> : null}
      </div>
    </Tv6Card>
  );
}
