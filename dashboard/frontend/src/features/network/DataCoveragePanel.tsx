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
import { ClubCrest } from "@/components/ui/ClubCrest";
import type { NetworkNode, SeasonStoryRow } from "@/types/forecast";

const TENURE_BUCKETS: Array<{ label: string; min: number; max: number }> = [
  { label: "1–3 mùa", min: 1, max: 3 },
  { label: "4–9 mùa", min: 4, max: 9 },
  { label: "10–19 mùa", min: 10, max: 19 },
  { label: "20 mùa trở lên", min: 20, max: Number.POSITIVE_INFINITY },
];

export function DataCoveragePanel({
  seasons,
  nodes,
  theme,
}: {
  seasons: SeasonStoryRow[];
  nodes: NetworkNode[];
  theme: "dark" | "light";
}) {
  const palette = getLabPalette(theme);
  const totalSeasons = seasons.length;

  const statusColor = (s: SeasonStoryRow["status"]) =>
    s === "full" ? palette.sky : s === "partial_source" ? palette.amber : palette.violet;

  const matchesOption = useMemo<EChartsOption>(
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
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const p = (params as Array<{ dataIndex: number }>)[0];
          const r = p ? seasons[p.dataIndex] : undefined;
          if (!r) return "";
          const note =
            r.status === "partial_source"
              ? "Dữ liệu nguồn thiếu trận"
              : r.status === "in_progress"
                ? `Đang diễn ra (vòng ${r.max_played}/38)`
                : "Đủ 38 vòng";
          return `<div style="font-weight:700">${escapeHtml(r.season)}</div><div>${r.matches} trận · ${note}</div>`;
        },
      },
      grid: { top: 24, left: 48, right: 24, bottom: 48 },
      xAxis: {
        type: "category",
        data: seasons.map((r) => r.season.slice(2)),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: palette.hairline } },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12, rotate: 60 },
      },
      yAxis: {
        type: "value",
        max: 400,
        splitNumber: 4,
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          type: "bar",
          barWidth: "62%",
          data: seasons.map((r) => ({
            value: r.matches,
            itemStyle: { color: statusColor(r.status), borderRadius: [3, 3, 0, 0] },
          })),
        },
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seasons, theme, palette],
  );

  const tenure = useMemo(() => {
    const sorted = [...nodes].sort((a, b) => b.seasons_in_league - a.seasons_in_league);
    return {
      buckets: TENURE_BUCKETS.map((b) => ({
        ...b,
        clubs: sorted.filter((n) => n.seasons_in_league >= b.min && n.seasons_in_league <= b.max),
      })),
      everPresent: sorted.filter((n) => n.seasons_in_league === totalSeasons),
      oneSeason: sorted.filter((n) => n.seasons_in_league === 1),
    };
  }, [nodes, totalSeasons]);

  const partial = seasons.filter((r) => r.status === "partial_source");
  const current = seasons.find((r) => r.status === "in_progress");
  const maxBucket = Math.max(1, ...tenure.buckets.map((b) => b.clubs.length));
  const shortStay = tenure.buckets
    .filter((b) => b.max <= 9)
    .reduce((acc, b) => acc + b.clubs.length, 0);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Số trận mỗi mùa trong dữ liệu</h3>
            <p className="dash-card-subtitle">Mỗi mùa 20 CLB, đủ mùa là 380 trận</p>
          </div>
        </div>
        <div className="dash-card-body space-y-3">
          <EChartBase option={matchesOption} height={220} ariaLabel="Số trận mỗi mùa" />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: palette.sky }} />
              Đủ 38 vòng
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: palette.amber }} />
              Nguồn thiếu trận
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: palette.violet }} />
              Mùa đang diễn ra
            </span>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed max-w-[68ch]">
            {partial.length > 0
              ? `${partial.map((r) => r.season).join(" và ")} chỉ có ${partial[0]?.matches} trận do dữ liệu nguồn bị thiếu, nên không được đưa vào các phép so sánh theo mùa đủ trận. `
              : ""}
            {current
              ? `Mùa ${current.season} đang diễn ra (${current.matches} trận, vòng ${current.max_played}), nên thứ hạng của mùa này còn có thể thay đổi đáng kể.`
              : ""}
          </p>
        </div>
      </div>

      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">Thời gian tham dự Ngoại hạng Anh của các CLB</h3>
            <p className="dash-card-subtitle">
              {nodes.length} CLB từng góp mặt trong {totalSeasons} mùa
            </p>
          </div>
        </div>
        <div className="dash-card-body space-y-4">
          <ul className="space-y-2">
            {tenure.buckets.map((b) => (
              <li key={b.label} className="grid grid-cols-[110px_1fr_32px] items-center gap-2 text-xs">
                <span className="text-ink-secondary">{b.label}</span>
                <span className="h-2.5 rounded-full bg-hairline overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-info-mark"
                    style={{ width: `${(b.clubs.length / maxBucket) * 100}%` }}
                  />
                </span>
                <span className="text-right font-mono tabular-nums text-ink">{b.clubs.length}</span>
              </li>
            ))}
          </ul>
          {tenure.everPresent.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-ink">
                Tham dự đủ {totalSeasons} mùa ({tenure.everPresent.length} CLB)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {tenure.everPresent.map((n) => (
                  <span
                    key={n.club_id}
                    className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-subtle/60 px-2 py-1 text-xs text-ink-secondary"
                  >
                    <ClubCrest teamName={n.team} size="xs" />
                    {n.team}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          <p className="text-xs text-ink-secondary leading-relaxed max-w-[68ch]">
            Nhiều CLB chỉ tham dự trong thời gian ngắn: {shortStay}/{nodes.length} CLB có dưới 10 mùa ở Ngoại hạng Anh
            {tenure.oneSeason.length > 0
              ? `, trong đó ${tenure.oneSeason.map((n) => n.team).join(", ")} chỉ tham dự một mùa`
              : ""}
            . CLB tham dự càng lâu thì càng có nhiều trận đấu và liên kết trong mạng lưới, điều này ảnh hưởng trực tiếp
            đến cách diễn giải sức mạnh mạng lưới ở phần sau.
          </p>
        </div>
      </div>
    </div>
  );
}
