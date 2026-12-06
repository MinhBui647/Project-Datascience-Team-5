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
  const lowest = rows.length ? rows.reduce((a, b) => a.avg_total_goals < b.avg_total_goals ? a : b) : null;
  const lowestAdv = rows.length ? rows.reduce((a, b) => a.home_adv_pct < b.home_adv_pct ? a : b) : null;
  const highestAdv = rows.length ? rows.reduce((a, b) => a.home_adv_pct > b.home_adv_pct ? a : b) : null;
  const covid = rows.find(row => row.season === "2020/21");
  const selectedRow = eda.seasons.find(row => row.season === selectedSeason);
  const incompleteCount = rows.filter(row => !row.complete).length;
  const sampleLabel = sample === "complete" ? "mùa đủ trận" : "mùa có dữ liệu";
  const fmt = (value: number, digits = 1) => value.toLocaleString("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const signed = (value: number) => `${value > 0 ? "+" : ""}${fmt(value, 1)}`;
  const total = rows.reduce((n, r) => n + r.n_matches, 0);
  const weightedGoals = total ? rows.reduce((n, r) => n + r.avg_total_goals * r.n_matches, 0) / total : 0;

  const options = useMemo(() => {
    const base: EChartsOption = {
      tooltip: { ...getLabTooltipStyle(theme), trigger: "axis", formatter: (params: unknown) => {
        const points = params as { axisValue?: string; seriesName?: string; value?: number }[];
        if (!Array.isArray(points)) return "";
        const row = rows.find(r => r.season === points[0]?.axisValue);
        return `<strong>${escapeHtml(points[0]?.axisValue)}</strong> · n=${escapeHtml(row?.n_matches.toLocaleString("vi-VN"))} trận${row && !row.complete ? " · chưa đủ mùa" : ""}<br/>` + points.map(p => `${escapeHtml(p.seriesName)}: ${escapeHtml(p.value !== undefined ? fmt(p.value, 2) : undefined)}`).join("<br/>");
      } },
      legend: { top: 4, left: 0, right: 0, type: "scroll", itemWidth: 14, textStyle: { color: palette.textSecondary, fontSize: 12 } },
      grid: { left: 16, right: 18, top: 55, bottom: 24, containLabel: true },
      xAxis: { type: "category", data: rows.map(r => r.season), axisTick: { show: false }, axisLine: { lineStyle: { color: palette.hairline } }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12, rotate: 40, hideOverlap: true, interval: Math.max(0, Math.ceil(rows.length / 9) - 1) } },
      yAxis: { type: "value", axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 }, splitLine: { lineStyle: { color: palette.hairline } } },
    };
    const highlight = rows.some(r => r.season === selectedSeason) ? { silent: true, symbol: "none", lineStyle: { color: palette.borderStrong, type: "dashed" as const }, label: { show: false }, data: [{ xAxis: selectedSeason }] } : undefined;
    const goals: EChartsOption = { ...base, series: [
      { name: "Tổng bàn / trận", type: "line", data: rows.map(r => ({ value: r.avg_total_goals, symbol: r.complete ? "circle" : "emptyCircle", itemStyle: { color: r.complete ? palette.emerald : palette.amber } })), symbolSize: 5, lineStyle: { width: 2.6 }, itemStyle: { color: palette.emerald }, markLine: highlight },
      { name: "Bàn chủ nhà", type: "line", data: rows.map(r => r.avg_home_goals), symbol: "none", lineStyle: { width: 1.5, type: "dashed" }, itemStyle: { color: palette.violet } },
      { name: "Bàn đội khách", type: "line", data: rows.map(r => r.avg_away_goals), symbol: "none", lineStyle: { width: 1.5, type: "dotted" }, itemStyle: { color: palette.amber } },
    ] };
    const advantage: EChartsOption = { ...base,
      yAxis: { type: "value", name: "Điểm phần trăm", nameTextStyle: { color: palette.textMuted, fontSize: 12, align: "left" }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: [{ name: "Chủ thắng − khách thắng", type: "bar", barMaxWidth: 18, itemStyle: { color: palette.emerald, borderRadius: [3, 3, 0, 0] }, data: rows.map(r => ({ value: r.home_adv_pct, itemStyle: { color: !r.complete ? palette.amber : r.home_adv_pct < 0 ? palette.rose : palette.emerald, opacity: r.season === selectedSeason ? 1 : 0.7 } })), markLine: { silent: true, symbol: "none", lineStyle: { color: palette.textMuted, type: "dashed" }, label: { show: false }, data: [{ yAxis: 0 }] } }],
    };
    return { goals, advantage };
  }, [rows, theme, palette, selectedSeason]);

  return <section id="eda-seasons" className="dash-card overflow-hidden scroll-mt-6" aria-labelledby="season-eda-title">
    <div className="dash-card-header gap-3 flex-wrap">
      <div>
        <div className="flex items-center gap-2 mb-1"><Badge tone="positive">EDA · Toàn cảnh giải đấu</Badge><span className="text-xs text-ink-muted">Premier League</span></div>
        <h2 id="season-eda-title" className="text-xl font-semibold tracking-tight text-ink">Giải đấu thay đổi như thế nào?</h2>
        <p className="dash-card-subtitle max-w-[68ch]">Đọc nhịp ghi bàn và chênh lệch tỷ lệ thắng nhà–khách trên cùng {rows.length} {sampleLabel}; đường đứt đánh dấu mùa đang chọn nếu có trong mẫu.</p>
      </div>
      <SegmentedControl ariaLabel="Mẫu so sánh xu hướng" value={sample} onChange={setSample} options={[{ value: "complete", label: "Mùa đủ trận" }, { value: "all", label: "Tất cả mùa" }]} />
    </div>
    {sample === "complete" && selectedRow && !selectedRow.complete ? <p className="border-b border-hairline px-5 py-3 text-xs leading-relaxed text-warning-ink">Mùa {selectedRow.season} hiện có {selectedRow.n_matches}/{selectedRow.expected_matches} trận, chưa được đưa vào hai biểu đồ khi chọn “Mùa đủ trận”. Chuyển sang “Tất cả mùa” để xem phần dữ liệu này.</p> : null}
    {rows.length ? <>
      <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-hairline divide-y sm:divide-y-0 sm:divide-x divide-hairline">
        <div className="px-5 py-4"><div className="flex items-center gap-2 text-xs text-ink-muted"><ChartNoAxesCombined size={14} />Nhịp ghi bàn toàn mẫu</div><p className="mt-2 font-mono text-3xl tabular-nums tracking-tight text-ink">{fmt(weightedGoals, 2)}<span className="ml-2 font-sans text-xs text-ink-muted">bàn / trận</span></p><p className="mt-1 text-xs text-ink-muted">{total.toLocaleString("vi-VN")} trận · {rows.length} mùa</p></div>
        <div className="px-5 py-4"><div className="flex items-center gap-2 text-xs text-ink-muted"><Target size={14} />Mùa nhiều bàn nhất trong mẫu</div><p className="mt-2 font-mono text-3xl tabular-nums tracking-tight text-positive-ink">{highest ? fmt(highest.avg_total_goals, 2) : "—"}<span className="ml-2 font-sans text-xs text-ink-muted">bàn / trận</span></p><p className="mt-1 text-xs text-ink-muted">{highest?.season} · {highest?.n_matches.toLocaleString("vi-VN")} trận</p></div>
        <div className="px-5 py-4"><div className="flex items-center gap-2 text-xs text-ink-muted"><ArrowDownRight size={14} />Lợi thế sân nhà thấp nhất</div><p className={`mt-2 font-mono text-3xl tabular-nums tracking-tight ${(lowestAdv?.home_adv_pct ?? 0) < 0 ? "text-negative-ink" : "text-info-ink"}`}>{lowestAdv ? fmt(lowestAdv.home_adv_pct, 1) : "—"}<span className="ml-2 font-sans text-xs text-ink-muted">điểm %</span></p><p className="mt-1 text-xs text-ink-muted">{lowestAdv?.season} · tỷ lệ thắng nhà trừ khách</p></div>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 px-4 sm:px-5 py-5">
        <div className="min-w-0"><h3 className="text-sm font-semibold text-ink">Mùa nào có nhiều bàn thắng hơn?</h3><p className="mt-1 text-xs text-ink-muted">Tổng bàn, bàn nhà và bàn khách đều tính trên số trận của từng mùa.</p><EChartBase option={options.goals} height={310} ariaLabel="Xu hướng tổng bàn, bàn nhà và bàn khách theo mùa" />{lowest && highest ? <p className="text-xs leading-relaxed text-ink-secondary max-w-[68ch]">Trong {rows.length} {sampleLabel}, mức trung bình nằm từ <strong className="font-semibold text-ink">{fmt(lowest.avg_total_goals, 2)} bàn/trận ở {lowest.season}</strong> đến <strong className="font-semibold text-ink">{fmt(highest.avg_total_goals, 2)} ở {highest.season}</strong>. Chênh lệch hai mốc là {fmt(highest.avg_total_goals - lowest.avg_total_goals, 2)} bàn/trận; hai cực trị này chưa cho thấy số bàn tăng đều qua thời gian.</p> : null}</div>
        <div className="min-w-0"><h3 className="text-sm font-semibold text-ink">Sân nhà có còn là lợi thế?</h3><p className="mt-1 text-xs text-ink-muted">Cột âm: đội khách thắng nhiều hơn chủ nhà trong mùa đó.</p><EChartBase option={options.advantage} height={310} ariaLabel="Chênh lệch tỷ lệ thắng sân nhà và sân khách theo mùa" />{lowestAdv && highestAdv ? <p className="text-xs leading-relaxed text-ink-secondary max-w-[68ch]">Chênh lệch nhà–khách dao động từ <strong className="font-semibold text-ink">{signed(lowestAdv.home_adv_pct)} điểm % ở {lowestAdv.season}</strong> đến <strong className="font-semibold text-ink">{signed(highestAdv.home_adv_pct)} ở {highestAdv.season}</strong>.{covid ? ` Riêng mùa COVID 2020/21, chủ nhà thắng ${fmt(covid.home_win_pct, 1)}%, khách thắng ${fmt(covid.away_win_pct, 1)}% (chênh ${signed(covid.home_adv_pct)} điểm %).` : ""} Biểu đồ chưa tách riêng ảnh hưởng của khán giả, lịch thi đấu và sức mạnh các đội.</p> : null}</div>
      </div>
    </> : <EmptyState title="Chưa có mùa đủ trận trong mẫu này" description="Chọn tất cả mùa để xem dữ liệu hiện có." onReset={() => setSample("all")} resetLabel="Xem tất cả mùa" />}
    <div className="dash-card-footer flex-wrap gap-2"><span>{sample === "complete" ? "Mùa đủ: 20 CLB · 380 trận · mỗi CLB 38 trận." : `${incompleteCount} mùa chưa đủ trận được giữ trong mẫu; điểm và cột cam giúp nhận diện, mức trung bình có thể chưa đại diện cả mùa.`}</span><span>Những khác biệt trên mô tả dữ liệu đã quan sát, chưa xác định nguyên nhân.</span></div>
  </section>;
}
