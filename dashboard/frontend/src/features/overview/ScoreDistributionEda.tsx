"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { ChevronDown } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle, getReadableTextOnBg, interpolateHex } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type { EdaExplorerResponse } from "@/types/eda";

export function ScoreDistributionEda({ data, theme }: { data: EdaExplorerResponse; theme: "dark" | "light" }) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const seasonMatches = data.goal_distribution.reduce((sum, row) => sum + row.count, 0);
  const mostFrequentGoals = data.goal_distribution.length ? data.goal_distribution.reduce((a, b) => a.count > b.count ? a : b) : null;
  const tiedGoalModes = mostFrequentGoals ? data.goal_distribution.filter(row => row.count === mostFrequentGoals.count).length : 0;
  const zeroGoalsCount = data.goal_distribution.find(row => row.goals === 0)?.count ?? 0;
  const share = (count: number) => seasonMatches ? (100 * count / seasonMatches).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) : "0";
  const highScoringCount = data.goal_distribution.filter((row) => row.goals >= 7).reduce((sum, row) => sum + row.count, 0);
  const highScoringPct = seasonMatches ? highScoringCount / seasonMatches * 100 : 0;
  const examplesQuery = useQuery({
    queryKey: ["eda-diagnostics", data.season, ...(data.snapshot_date ? [data.snapshot_date] : [])],
    queryFn: () => forecastApi.getEdaDiagnostics({ season: data.season, snapshot_date: data.snapshot_date ?? undefined }),
    enabled: examplesOpen && highScoringCount > 0,
    staleTime: 60_000,
  });
  const examples = examplesQuery.data?.anomalies.find((row) => row.key === "goal_burst")?.samples ?? [];
  const options = useMemo(() => {
    const maxGoals = Math.max(5, ...data.score_cells.flatMap(c => [c.home_goals, c.away_goals]));
    const maxCount = Math.max(1, ...data.score_cells.map(c => c.count));
    const stops = theme === "dark"
      ? ["#131C28", "#0F3B36", "#065F46", "#10B981", "#34D399"]
      : ["#F1F5F9", "#A7F3D0", "#34D399", "#047857", "#065F46"];
    const cells = Array.from({ length: maxGoals + 1 }, (_, h) => Array.from({ length: maxGoals + 1 }, (_, a) => {
      const c = data.score_cells.find(c => c.home_goals === h && c.away_goals === a);
      const count = c?.count ?? 0;
      const cellHex = interpolateHex(stops, count / maxCount);
      return { value: [h, a, count, c?.pct ?? 0], label: { color: getReadableTextOnBg(cellHex, theme) } };
    })).flat();
    const heatmap: EChartsOption = {
      tooltip: { ...getLabTooltipStyle(theme), formatter: (params: unknown) => { const v = (params as { value?: number[] }).value; return v ? `Tỷ số ${escapeHtml(v[0])}–${escapeHtml(v[1])}<br/>${escapeHtml(v[2])} trận · ${escapeHtml(Number(v[3] ?? 0).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}%` : ""; } },
      grid: { top: 22, left: 20, right: 10, bottom: 38, containLabel: true },
      xAxis: { type: "category", data: Array.from({ length: maxGoals + 1 }, (_, i) => String(i)), name: "Bàn chủ nhà", nameLocation: "middle", nameGap: 28, nameTextStyle: { color: palette.textMuted, fontSize: 12 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 }, splitArea: { show: true } },
      yAxis: { type: "category", data: Array.from({ length: maxGoals + 1 }, (_, i) => String(i)), name: "Bàn khách", nameTextStyle: { color: palette.textMuted, fontSize: 12 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 } },
      visualMap: { show: false, min: 0, max: maxCount, dimension: 2, inRange: { color: stops } },
      series: [{ type: "heatmap", data: cells, label: { show: true, fontFamily: CHART_FONT_MONO, fontSize: 12, formatter: (params: unknown) => { const v = (params as { value?: number[] }).value; return v && v[2] ? String(v[2]) : ""; } }, itemStyle: { borderWidth: 2, borderColor: palette.surface } }],
    };
    const distribution: EChartsOption = {
      tooltip: { ...getLabTooltipStyle(theme), trigger: "axis" },
      grid: { top: 22, left: 16, right: 12, bottom: 38, containLabel: true },
      xAxis: { type: "category", data: data.goal_distribution.map(r => `${r.goals}`), name: "Tổng bàn trong trận", nameLocation: "middle", nameGap: 28, nameTextStyle: { color: palette.textMuted, fontSize: 12 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 }, axisTick: { show: false } },
      yAxis: { type: "value", axisLabel: { formatter: "{value}%", color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: [{ name: "Tỷ lệ trận (%)", type: "bar", data: data.goal_distribution.map(r => ({ value: r.pct, itemStyle: { color: r.goals >= 7 ? palette.amber : palette.violet } })), barMaxWidth: 26, itemStyle: { color: palette.violet, borderRadius: [3, 3, 0, 0] } }],
    };
    return { heatmap, distribution };
  }, [data, theme, palette]);
  const most = seasonMatches > 0 && data.score_cells.length ? data.score_cells.reduce((a, b) => a.count > b.count ? a : b) : null;
  const tiedScoreModes = most ? data.score_cells.filter(row => row.count === most.count).length : 0;
  return <section id="eda-scores" className="dash-card scroll-mt-6">
    <div className="dash-card-header flex-wrap gap-3"><div><h3 className="dash-card-title">Phân phối tỷ số &amp; tổng bàn ({data.season === "all" ? "toàn bộ mùa" : `mùa ${data.season}`})</h3><p className="dash-card-subtitle">Toàn giải · {seasonMatches.toLocaleString("vi-VN")} trận có tỷ số trong bộ lọc.</p></div>{most ? <Badge tone="info">Tỷ số phổ biến: {most.home_goals}–{most.away_goals} · {share(most.count)}%</Badge> : null}</div>
    {seasonMatches > 0 ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 px-4 sm:px-5 py-4"><div className="min-w-0"><h4 className="text-xs font-semibold text-ink">Những tỷ số nào lặp lại nhiều nhất?</h4><EChartBase option={options.heatmap} height={260} ariaLabel="Heatmap số trận theo tỷ số thực tế chủ nhà và đội khách" />{most ? <p className="text-xs leading-relaxed text-ink-secondary max-w-[68ch]">Tỷ số <strong className="font-semibold text-ink">{most.home_goals}–{most.away_goals}</strong> xuất hiện {most.count.toLocaleString("vi-VN")} lần ({share(most.count)}% trong {seasonMatches.toLocaleString("vi-VN")} trận){tiedScoreModes > 1 ? `, đồng hạng thường gặp nhất với ${tiedScoreModes - 1} tỷ số khác` : ", là tỷ số thường gặp nhất trong mẫu"}. Ô càng đậm biểu thị số trận càng nhiều.</p> : null}</div><div className="min-w-0"><h4 className="text-xs font-semibold text-ink">Phần lớn các trận có bao nhiêu bàn?</h4><EChartBase option={options.distribution} height={260} ariaLabel="Phân phối tỷ lệ trận theo tổng bàn thắng" />{mostFrequentGoals && seasonMatches > 0 ? <p className="text-xs leading-relaxed text-ink-secondary max-w-[68ch]">Tổng <strong className="font-semibold text-ink">{mostFrequentGoals.goals} bàn</strong> là {tiedGoalModes > 1 ? "một trong những mức thường gặp nhất" : "mức thường gặp nhất"}, chiếm {share(mostFrequentGoals.count)}%. Trận không có bàn thắng chiếm {share(zeroGoalsCount)}% ({zeroGoalsCount.toLocaleString("vi-VN")} trận); nhóm từ 7 bàn chiếm {share(highScoringCount)}% ({highScoringCount.toLocaleString("vi-VN")} trận), cùng tính trên {seasonMatches.toLocaleString("vi-VN")} trận.</p> : null}</div></div> : <EmptyState title="Chưa có tỷ số trong bộ lọc này" />}
    {highScoringCount > 0 ? (
      <details open={examplesOpen} onToggle={(event) => setExamplesOpen(event.currentTarget.open)} className="group border-t border-hairline px-4 sm:px-5">
        <summary className="flex min-h-[44px] md:min-h-[32px] cursor-pointer list-none flex-wrap items-center justify-between gap-2 py-3 text-xs [&::-webkit-details-marker]:hidden">
          <span className="text-ink-secondary"><strong className="font-semibold text-ink">{highScoringCount.toLocaleString("vi-VN")} trận có từ 7 bàn thắng</strong><span className="ml-2">({highScoringPct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% số trận trong bộ lọc)</span></span>
          <span className="inline-flex items-center gap-1.5 font-medium text-info-ink">Xem các trận<ChevronDown size={14} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" /></span>
        </summary>
        {examplesOpen ? <div className="border-t border-hairline pb-3">
          <p className="pt-3 text-xs leading-relaxed text-ink-muted max-w-[68ch]">Các cột màu vàng trong biểu đồ là những trận có từ 7 bàn. Đây là ví dụ về phần ít gặp của phân phối bàn thắng.</p>
          {examplesQuery.isLoading ? <LoadingSkeleton rows={2} /> : null}
          {examplesQuery.isError ? <ErrorBanner message={(examplesQuery.error as Error).message} onRetry={() => examplesQuery.refetch()} /> : null}
          {examples.length ? <ul className="grid grid-cols-1 gap-x-6 md:grid-cols-2" aria-label="Các trận có từ 7 bàn thắng trong mùa">
            {examples.map((sample, index) => {
              const score = sample.detail.match(/^(\d+)\s*[–−-]\s*(\d+)/);
              return <li key={`${sample.match_id}-${index}`} className="border-b border-hairline py-3 last:border-b-0">
                <time dateTime={sample.date} className="mb-2 block text-xs font-mono text-ink-muted">{sample.date.slice(0, 10).split("-").reverse().join("/")}</time>
                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-ink"><ClubCrest teamName={sample.home_team} size="xs" /><span>{sample.home_team}</span></span>
                  <span className="rounded bg-subtle px-2 py-1 font-mono font-semibold tabular-nums text-ink">{score ? `${score[1]}–${score[2]}` : "vs"}</span>
                  <span className="flex min-w-0 items-center justify-end gap-2 text-right font-medium text-ink"><span>{sample.away_team}</span><ClubCrest teamName={sample.away_team} size="xs" /></span>
                </div>
              </li>;
            })}
          </ul> : !examplesQuery.isLoading && !examplesQuery.isError ? <p className="py-3 text-xs text-ink-muted">Chưa có danh sách trận để minh họa trong dữ liệu trả về.</p> : null}
          {examples.length > 0 && examples.length < highScoringCount ? <p className="pt-2 text-xs text-ink-muted">Đang hiển thị {examples.length} ví dụ trong {highScoringCount} trận có từ 7 bàn.</p> : null}
        </div> : null}
      </details>
    ) : null}
    <div className="dash-card-footer"><span>Ngưỡng từ 7 bàn dùng để xem phần đuôi phân phối và các trận minh họa; tổng bàn cao không tự động có nghĩa dữ liệu sai. Các tỷ lệ chỉ mô tả những trận đã có trong bộ lọc.</span></div>
  </section>;
}
