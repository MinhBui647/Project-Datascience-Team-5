"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { ArrowDownRight, ChartNoAxesCombined, Target } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EmptyState } from "@/components/ui/EmptyState";
import type { EdaExplorerResponse } from "@/types/eda";

export function SeasonEdaStory({ eda, selectedSeason, theme }: {
  eda: EdaExplorerResponse;
  selectedSeason: string;
  theme: "dark" | "light";
}) {
  const [sample, setSample] = useState<"complete" | "all">("complete");
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const completeSeasons = useMemo(() => eda.seasons.filter(s => s.complete).map(s => s.season), [eda]);
  const rows = useMemo(() => eda.seasons.filter(s => sample === "all" || completeSeasons.includes(s.season)), [eda, sample, completeSeasons]);
  const highest = rows.length ? rows.reduce((a, b) => a.avg_total_goals > b.avg_total_goals ? a : b) : null;
  const lowestAdv = rows.length ? rows.reduce((a, b) => a.home_adv_pct < b.home_adv_pct ? a : b) : null;
  const total = rows.reduce((n, r) => n + r.n_matches, 0);
  const weightedGoals = total ? rows.reduce((n, r) => n + r.avg_total_goals * r.n_matches, 0) / total : 0;

  const options = useMemo(() => {
    const base: EChartsOption = {
      tooltip: { ...getLabTooltipStyle(theme), trigger: "axis", formatter: (params: unknown) => {
        const points = params as { axisValue?: string; seriesName?: string; value?: number }[];
        if (!Array.isArray(points)) return "";
        const row = rows.find(r => r.season === points[0]?.axisValue);
        return `<strong>${escapeHtml(points[0]?.axisValue)}</strong> · n=${escapeHtml(row?.n_matches)} trận${row && !row.complete ? " · chưa đủ mùa" : ""}<br/>` + points.map(p => `${escapeHtml(p.seriesName)}: ${escapeHtml(p.value?.toFixed(2))}`).join("<br/>");
      } },
      legend: { top: 4, left: 0, right: 0, type: "scroll", itemWidth: 14, textStyle: { color: palette.textSecondary, fontSize: 11 } },
      grid: { left: 44, right: 18, top: 55, bottom: 62 },
      xAxis: { type: "category", data: rows.map(r => r.season), axisTick: { show: false }, axisLine: { lineStyle: { color: palette.hairline } }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10, rotate: 40, interval: Math.max(0, Math.ceil(rows.length / 9) - 1) } },
      yAxis: { type: "value", axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10 }, splitLine: { lineStyle: { color: palette.hairline } } },
    };
    const highlight = rows.some(r => r.season === selectedSeason) ? { silent: true, symbol: "none", lineStyle: { color: palette.borderStrong, type: "dashed" as const }, label: { show: false }, data: [{ xAxis: selectedSeason }] } : undefined;
    const goals: EChartsOption = { ...base, series: [
      { name: "Tổng bàn / trận", type: "line", data: rows.map(r => r.avg_total_goals), symbolSize: 5, lineStyle: { width: 2.6 }, itemStyle: { color: palette.emerald }, markLine: highlight },
      { name: "Bàn chủ nhà", type: "line", data: rows.map(r => r.avg_home_goals), symbol: "none", lineStyle: { width: 1.5, type: "dashed" }, itemStyle: { color: palette.violet } },
      { name: "Bàn đội khách", type: "line", data: rows.map(r => r.avg_away_goals), symbol: "none", lineStyle: { width: 1.5, type: "dotted" }, itemStyle: { color: palette.amber } },
    ] };
    const advantage: EChartsOption = { ...base,
      yAxis: { type: "value", name: "Điểm phần trăm", nameTextStyle: { color: palette.textMuted, fontSize: 10 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10 }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: [{ name: "Chủ thắng − khách thắng", type: "bar", barMaxWidth: 18, itemStyle: { color: palette.emerald, borderRadius: [3, 3, 0, 0] }, data: rows.map(r => ({ value: r.home_adv_pct, itemStyle: { color: r.home_adv_pct < 0 ? palette.rose : !completeSeasons.includes(r.season) ? palette.amber : palette.emerald, opacity: r.season === selectedSeason ? 1 : 0.7 } })), markLine: { silent: true, symbol: "none", lineStyle: { color: palette.textMuted, type: "dashed" }, label: { show: false }, data: [{ yAxis: 0 }] } }],
    };
    return { goals, advantage };
  }, [rows, theme, palette, selectedSeason, completeSeasons]);

  return <section id="eda-seasons" className="dash-card overflow-hidden scroll-mt-6" aria-labelledby="season-eda-title">
    <div className="dash-card-header gap-3 flex-wrap">
      <div>
        <div className="flex items-center gap-2 mb-1"><Badge tone="positive">EDA · Toàn cảnh giải đấu</Badge><span className="text-[11px] text-ink-muted">Premier League</span></div>
        <h2 id="season-eda-title" className="text-xl font-semibold tracking-tight text-ink">Giải đấu thay đổi như thế nào?</h2>
        <p className="dash-card-subtitle">Đọc nhịp ghi bàn và lợi thế sân nhà qua từng mùa; đường đứt đánh dấu mùa đang chọn.</p>
      </div>
      <SegmentedControl ariaLabel="Mẫu so sánh xu hướng" value={sample} onChange={setSample} options={[{ value: "complete", label: "Mùa đủ trận" }, { value: "all", label: "Tất cả mùa" }]} />
    </div>
    {rows.length ? <>
      <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-hairline divide-y sm:divide-y-0 sm:divide-x divide-hairline">
        <div className="px-5 py-4"><div className="flex items-center gap-2 text-xs text-ink-muted"><ChartNoAxesCombined size={14} />Nhịp ghi bàn toàn mẫu</div><p className="mt-2 font-mono text-3xl tabular-nums tracking-tight text-ink">{weightedGoals.toFixed(2)}<span className="ml-2 font-sans text-xs text-ink-muted">bàn / trận</span></p><p className="mt-1 text-xs text-ink-muted">{total.toLocaleString("vi-VN")} trận · {rows.length} mùa</p></div>
        <div className="px-5 py-4"><div className="flex items-center gap-2 text-xs text-ink-muted"><Target size={14} />Mùa nhiều bàn nhất trong mẫu</div><p className="mt-2 font-mono text-3xl tabular-nums tracking-tight text-positive-ink">{highest?.avg_total_goals.toFixed(2)}<span className="ml-2 font-sans text-xs text-ink-muted">bàn / trận</span></p><p className="mt-1 text-xs text-ink-muted">{highest?.season} · {highest?.n_matches} trận</p></div>
        <div className="px-5 py-4"><div className="flex items-center gap-2 text-xs text-ink-muted"><ArrowDownRight size={14} />Lợi thế sân nhà thấp nhất</div><p className={`mt-2 font-mono text-3xl tabular-nums tracking-tight ${(lowestAdv?.home_adv_pct ?? 0) < 0 ? "text-negative-ink" : "text-info-ink"}`}>{lowestAdv?.home_adv_pct.toFixed(1)}<span className="ml-2 font-sans text-xs text-ink-muted">điểm %</span></p><p className="mt-1 text-xs text-ink-muted">{lowestAdv?.season} · tỷ lệ thắng nhà trừ khách</p></div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 px-4 sm:px-5 py-5">
        <div className="min-w-0"><h3 className="text-sm font-semibold text-ink">01 / Nhịp ghi bàn</h3><p className="mt-1 text-xs text-ink-muted">Cùng thước đo bàn / trận, so sánh trực tiếp giữa các mùa.</p><EChartBase option={options.goals} height={310} ariaLabel="Xu hướng tổng bàn, bàn nhà và bàn khách theo mùa" /></div>
        <div className="min-w-0"><h3 className="text-sm font-semibold text-ink">02 / Sân nhà có còn là lợi thế?</h3><p className="mt-1 text-xs text-ink-muted">Cột âm: đội khách thắng nhiều hơn chủ nhà trong mùa đó.</p><EChartBase option={options.advantage} height={310} ariaLabel="Chênh lệch tỷ lệ thắng sân nhà và sân khách theo mùa" /></div>
      </div>
    </> : <EmptyState title="Chưa có mùa đủ trận trong mẫu này" description="Chọn tất cả mùa để xem dữ liệu hiện có." onReset={() => setSample("all")} resetLabel="Xem tất cả mùa" />}
    <div className="dash-card-footer flex-wrap gap-2"><span>{sample === "complete" ? "Mùa đủ: 20 CLB · 380 trận · mỗi CLB 38 trận." : "Cột cam: mùa chưa đủ trận; mức trung bình có thể chưa đại diện cả mùa."}</span><span>Mô tả quan sát; chưa xác định quan hệ nhân quả.</span></div>
  </section>;
}
