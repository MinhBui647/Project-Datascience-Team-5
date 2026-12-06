"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { Crosshair } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import type { Tv6ChanceMetric, Tv6ChancesPanel } from "@/types/tv6";
import { num, pct, TeamDot, Tv6Card, type Tv6Theme, teamColors } from "./tv6Shared";

interface Side {
  attacker: string;
  defender: string;
  attColor: string;
  defColor: string;
  att: (m: Tv6ChanceMetric) => number | null;
  def: (m: Tv6ChanceMetric) => number | null;
  attPct: (m: Tv6ChanceMetric) => number | null;
  defPct: (m: Tv6ChanceMetric) => number | null;
}

function index(v: number | null, avg: number | null): number | null {
  if (v === null || avg === null || avg <= 0) return null;
  return Math.round((v / avg) * 100);
}

function Butterfly({ metrics, side, theme }: { metrics: Tv6ChanceMetric[]; side: Side; theme: Tv6Theme }) {
  const palette = getLabPalette(theme);
  const option = useMemo<EChartsOption>(() => {
    const att = metrics.map((m) => index(side.att(m), m.league_avg));
    const def = metrics.map((m) => index(side.def(m), m.league_avg));
    const max = Math.max(160, ...att.map((v) => v ?? 0), ...def.map((v) => v ?? 0));
    // Chừa khoảng trống ở 2 đầu để nhãn số của thanh dài nhất không bị cắt.
    const bound = Math.ceil((max * 1.15) / 20) * 20;
    const ref = {
      silent: true,
      symbol: "none",
      lineStyle: { color: palette.textMuted, type: "dashed" as const, width: 1 },
      label: { show: false },
    };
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
          const i = (list[0] as { dataIndex?: number })?.dataIndex;
          const m = typeof i === "number" ? metrics[i] : undefined;
          if (!m) return "";
          return `<div style="font-weight:700;margin-bottom:4px">${escapeHtml(m.label)} / trận</div>
            <div>${escapeHtml(side.attacker)} tạo ra: <b style="font-family:${CHART_FONT_MONO}">${num(side.att(m), 2)}</b> · xếp trên ${pct(side.attPct(m))} số đội</div>
            <div>${escapeHtml(side.defender)} để đối thủ tạo: <b style="font-family:${CHART_FONT_MONO}">${num(side.def(m), 2)}</b> · nhiều hơn ${pct(side.defPct(m))} số đội</div>
            <div style="color:${palette.textMuted};margin-top:4px">Trung bình giải: ${num(m.league_avg, 2)}</div>`;
        },
      },
      grid: { top: 8, left: 8, right: 8, bottom: 8, containLabel: true },
      xAxis: {
        type: "value",
        min: -bound,
        max: bound,
        axisLabel: { show: false },
        splitLine: { show: false },
      },
      yAxis: {
        type: "category",
        data: metrics.map((m) => m.label),
        inverse: true,
        position: "left",
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textSecondary, fontSize: 12 },
      },
      series: [
        {
          name: `${side.attacker} tạo ra`,
          type: "bar",
          stack: "b",
          barWidth: 12,
          data: att.map((v) => ({ value: v === null ? null : -v, itemStyle: { color: side.attColor, borderRadius: [4, 0, 0, 4] } })),
          label: {
            show: true,
            position: "left",
            formatter: (p: unknown) => {
              const v = (p as { value?: number }).value;
              return typeof v === "number" ? `${Math.abs(v)}` : "";
            },
            color: palette.textSecondary,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
          },
          markLine: { ...ref, data: [{ xAxis: -100 }, { xAxis: 100 }] },
        },
        {
          name: `${side.defender} để đối thủ tạo`,
          type: "bar",
          stack: "b",
          barWidth: 12,
          data: def.map((v) => ({ value: v, itemStyle: { color: side.defColor, borderRadius: [0, 4, 4, 0] } })),
          label: {
            show: true,
            position: "right",
            formatter: (p: unknown) => {
              const v = (p as { value?: number }).value;
              return typeof v === "number" ? `${v}` : "";
            },
            color: palette.textSecondary,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
          },
        },
      ],
    };
  }, [metrics, side, theme, palette]);
  return <EChartBase option={option} height={Math.max(200, 44 + metrics.length * 30)} ariaLabel={`${side.attacker} tấn công so với ${side.defender} phòng ngự`} />;
}

export function ChancesPanel({ data, theme, home, away }: { data: Tv6ChancesPanel; theme: Tv6Theme; home: string; away: string }) {
  const c = teamColors(theme);
  const sides: Side[] = [
    {
      attacker: home, defender: away, attColor: c.home, defColor: c.away,
      att: (m) => m.home_for, def: (m) => m.away_against, attPct: (m) => m.home_for_pct, defPct: (m) => m.away_against_pct,
    },
    {
      attacker: away, defender: home, attColor: c.away, defColor: c.home,
      att: (m) => m.away_for, def: (m) => m.home_against, attPct: (m) => m.away_for_pct, defPct: (m) => m.home_against_pct,
    },
  ];
  return (
    <Tv6Card
      index="2"
      title="Tạo và nhận cơ hội"
      question="Hàng công của đội này mạnh ở đâu, và có đánh đúng vào điểm yếu phòng ngự của đội kia không?"
      status={data.status}
      icon={<Crosshair size={15} className="text-info-ink" />}
    >
      <p className="text-xs text-ink-secondary">
        Trung bình {data.window} trận gần nhất, quy về chỉ số so với trung bình giải mùa {data.season} ({data.n_teams} đội):
        100 = bằng trung bình, 130 = cao hơn 30%. Thanh dài ở cả hai phía nghĩa là hàng công mạnh gặp hàng thủ yếu.
      </p>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {sides.map((s) => (
          <div key={s.attacker} className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <TeamDot color={s.attColor} /> {s.attacker} tấn công
              <span className="text-ink-muted">vs</span>
              <TeamDot color={s.defColor} /> {s.defender} phòng ngự
            </div>
            <div className="flex justify-between text-xs text-ink-muted">
              <span>◀ {s.attacker} tạo ra</span>
              <span>{s.defender} để đối thủ tạo ▶</span>
            </div>
            <Butterfly metrics={data.metrics} side={s} theme={theme} />
          </div>
        ))}
      </div>
      {data.insights.length ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
          {data.insights.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-secondary">Không có chỉ số nào chênh lệch rõ rệt giữa hai đội (đều nằm quanh mức trung bình giải).</p>
      )}
    </Tv6Card>
  );
}
