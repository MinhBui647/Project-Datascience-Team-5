"use client";

import { useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { BatteryMedium } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import type { Tv6RestPanel, Tv6TeamRest } from "@/types/tv6";
import { pct, ResultPill, shortDate, Stat, TeamHeading, Tv6Card, type Tv6Theme, teamColors } from "./tv6Shared";

function TeamRest({ data, color, hasDate }: { data: Tv6TeamRest; color: string; hasDate: boolean }) {
  return (
    <div className="space-y-3">
      <TeamHeading team={data.team} color={color} />
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Ngày nghỉ" value={hasDate ? (data.rest_days ?? "—") : "—"} hint={`Trận trước: ${shortDate(data.last_match_date)}`} />
        <Stat label="Số trận 14 ngày qua" value={hasDate ? (data.matches_14d ?? "—") : "—"} />
        <Stat label="Số trận 21 ngày qua" value={hasDate ? (data.matches_21d ?? "—") : "—"} />
      </div>
      <ol className="space-y-1">
        {[...data.recent].reverse().map((m) => (
          <li key={`${m.date}-${m.opponent}`} className="flex items-center gap-2 text-xs">
            <span className="w-16 shrink-0 font-mono text-ink-muted">{shortDate(m.date)}</span>
            <ResultPill result={m.result} />
            <span className="font-mono tabular-nums text-ink">{m.score}</span>
            <span className="truncate text-ink-secondary">
              {m.venue === "H" ? "gặp" : "làm khách"} {m.opponent}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function RestPanel({ data, theme }: { data: Tv6RestPanel; theme: Tv6Theme }) {
  const palette = getLabPalette(theme);
  const c = teamColors(theme);
  const hasDate = data.match_date !== null;
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const option = useMemo<EChartsOption | null>(() => {
    if (!data.buckets.length) return null;
    const cats = data.buckets.map((b) => b.key);
    const byKey = Object.fromEntries(data.buckets.map((b) => [b.key, b]));
    const barHome = "#0369A1";
    const barDraw = theme === "dark" ? "#475569" : "#334155";
    const barAway = "#6D28D9";
    const seg = (field: "home_win" | "draw" | "away_win", name: string, color: string) => ({
      name,
      type: "bar" as const,
      stack: "r",
      barWidth: isNarrow ? 16 : 18,
      itemStyle: { color },
      data: data.buckets.map((b) => {
        const faded = Boolean(data.bucket_key && b.key !== data.bucket_key);
        return {
          value: b[field] ?? 0,
          label: {
            color: faded ? palette.textPrimary : "#FFFFFF",
          },
          itemStyle: {
            color,
            opacity: faded ? 0.45 : 1,
            borderColor: palette.surface,
            borderWidth: 1,
          },
        };
      }),
      label: {
        show: true,
        formatter: (p: unknown) => {
          const v = (p as { value?: number }).value ?? 0;
          return v >= 0.12 ? pct(v) : "";
        },
        color: "#FFFFFF",
        fontFamily: CHART_FONT_MONO,
        fontSize: 12,
        fontWeight: 600,
      },
      emphasis: { focus: "none" as const },
    });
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
          const b = typeof idx === "number" ? data.buckets[idx] : undefined;
          if (!b) return "";
          return `<div style="font-weight:700;margin-bottom:4px">${escapeHtml(b.label)}</div>
            <div>Chủ nhà thắng: <b>${pct(b.home_win, 1)}</b></div>
            <div>Hòa: <b>${pct(b.draw, 1)}</b></div>
            <div>Khách thắng: <b>${pct(b.away_win, 1)}</b></div>
            <div>Điểm TB của chủ nhà: <b>${b.home_ppg?.toFixed(2) ?? "—"}</b></div>
            <div style="margin-top:4px;color:${palette.textMuted}">${b.n.toLocaleString("vi-VN")} trận</div>`;
        },
      },
      legend: {
        top: 0,
        left: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
        data: ["Chủ nhà thắng", "Hòa", "Khách thắng"],
      },
      grid: {
        top: isNarrow ? 44 : 32,
        left: isNarrow ? 8 : 172,
        right: 68,
        bottom: 8,
      },
      xAxis: { type: "value", max: 1, show: false },
      yAxis: {
        type: "category",
        data: cats,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          show: !isNarrow,
          formatter: (k: string) => (k === data.bucket_key ? `{sel|▶ ${byKey[k]?.label ?? k}}` : `{n|${byKey[k]?.label ?? k}}`),
          rich: {
            sel: { color: palette.textPrimary, fontWeight: 700, fontSize: 12 },
            n: { color: palette.textSecondary, fontSize: 12 },
          },
        },
      },
      series: [
        ...(isNarrow
          ? [
              {
                name: "_bucket_labels",
                type: "bar" as const,
                barGap: "-100%",
                barWidth: 16,
                silent: true,
                tooltip: { show: false },
                data: data.buckets.map(() => 1),
                itemStyle: { color: "transparent" },
                label: {
                  show: true,
                  position: "insideTopLeft" as const,
                  distance: 0,
                  offset: [0, -18],
                  formatter: (p: { dataIndex?: number }) => {
                    const b = data.buckets[p.dataIndex ?? 0];
                    if (!b) return "";
                    return b.key === data.bucket_key ? `▶ ${b.label}` : b.label;
                  },
                  color: palette.textSecondary,
                  fontFamily: CHART_FONT_SANS,
                  fontSize: 12,
                  fontWeight: 600,
                },
              },
            ]
          : []),
        seg("home_win", "Chủ nhà thắng", barHome),
        seg("draw", "Hòa", barDraw),
        seg("away_win", "Khách thắng", barAway),
        // Số trận mỗi nhóm, hiển thị ở cuối thanh
        {
          name: "n",
          type: "scatter",
          symbolSize: 0,
          data: data.buckets.map(() => 1),
          label: {
            show: true,
            position: "right",
            distance: 6,
            formatter: (p: unknown) => {
              const i = (p as { dataIndex: number }).dataIndex;
              return `n=${(data.buckets[i]?.n ?? 0).toLocaleString("vi-VN")}`;
            },
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
          },
          tooltip: { show: false },
          silent: true,
        },
      ],
    };
  }, [data, palette, theme, isNarrow]);

  const current = data.buckets.find((b) => b.key === data.bucket_key);
  const equal = data.buckets.find((b) => b.key === "equal");
  let reading: string | null = null;
  if (current && equal && data.home && data.away && data.rest_diff !== null) {
    const delta = (current.home_win ?? 0) - (equal.home_win ?? 0);
    reading =
      data.rest_diff === 0
        ? `Hai đội có cùng số ngày nghỉ (${data.home.rest_days} ngày). Trong lịch sử, chủ nhà thắng ${pct(equal.home_win)} các trận như vậy.`
        : `${data.rest_diff > 0 ? data.home.team : data.away.team} được nghỉ nhiều hơn ${Math.abs(data.rest_diff)} ngày. ` +
          `Ở nhóm này, chủ nhà thắng ${pct(current.home_win)} (${current.n.toLocaleString("vi-VN")} trận), ` +
          `${Math.abs(delta) < 0.02 ? "gần như không khác" : delta > 0 ? `cao hơn ${pct(delta)}` : `thấp hơn ${pct(-delta)}`} so với khi nghỉ bằng nhau.`;
  }

  return (
    <Tv6Card
      index="4"
      title="Lịch và thể lực"
      question="Đội nào nghỉ nhiều hơn, và chênh lệch ngày nghỉ đi cùng kết quả thế nào?"
      status={data.status}
      icon={<BatteryMedium size={15} className="text-warning-ink" />}
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {data.home ? <TeamRest data={data.home} color={c.home} hasDate={hasDate} /> : null}
        {data.away ? <TeamRest data={data.away} color={c.away} hasDate={hasDate} /> : null}
      </div>
      <div className="space-y-2 border-t border-hairline pt-4">
        <h3 className="text-sm font-semibold text-ink">
          Kết quả theo chênh lệch ngày nghỉ{" "}
          <span className="font-normal text-ink-muted">· {data.league_n.toLocaleString("vi-VN")} trận Premier League</span>
        </h3>
        {reading ? <p className="text-sm text-ink">{reading}</p> : null}
        <EChartBase option={option} height={isNarrow ? 300 : 220} ariaLabel="Tỷ lệ thắng hòa thua theo chênh lệch ngày nghỉ" />
        {data.note ? <p className="text-xs text-ink-muted">{data.note}</p> : null}
      </div>
    </Tv6Card>
  );
}
