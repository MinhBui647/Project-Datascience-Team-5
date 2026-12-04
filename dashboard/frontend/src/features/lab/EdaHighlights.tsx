"use client";

import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { ArrowRight, BookOpen } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, getLabPalette, getLabTooltipStyle } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type { EdaSeasonTrend } from "@/types/eda";

const number = (value: number, digits = 0) => value.toLocaleString("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits });

export function EdaHighlights() {
  const theme = useDashboardStore((state) => state.theme);
  const setActiveTab = useDashboardStore((state) => state.setActiveTab);
  const queries = useQueries({ queries: [
    { queryKey: ["eda-explorer", "all", "Arsenal", "all"], queryFn: () => forecastApi.getEdaExplorer({ season: "all", team: "Arsenal", venue: "all" }), staleTime: 60_000 },
    { queryKey: ["eda-features", "all"], queryFn: () => forecastApi.getEdaFeatures({ season: "all" }), staleTime: 60_000 },
  ] });
  const history = queries[0].data;
  const featureData = queries[1].data;
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const complete = useMemo(() => history?.seasons.filter((row) => row.complete) ?? [], [history]);
  const matches = complete.reduce((total, row) => total + row.n_matches, 0);
  const mean = (field: "home_win_pct" | "draw_pct" | "away_win_pct" | "avg_home_goals" | "avg_away_goals") =>
    matches ? complete.reduce((sum, row) => sum + row[field] * row.n_matches, 0) / matches : 0;
  const home = mean("home_win_pct"), draw = mean("draw_pct"), away = mean("away_win_pct");
  const homeEdge = home - away;
  const peak = complete.reduce<EdaSeasonTrend | null>((best, row) => !best || row.avg_total_goals > best.avg_total_goals ? row : best, null);
  const low = complete.reduce<EdaSeasonTrend | null>((best, row) => !best || row.avg_total_goals < best.avg_total_goals ? row : best, null);
  const reversed = complete.filter((row) => row.home_adv_pct < 0);
  const xg = featureData?.features.find((row) => row.feature === "diff_xg5");
  const core = ["elo_diff", "diff_points5", "diff_xg5", "h2h_home_points"].flatMap((name) => {
    const row = featureData?.features.find((feature) => feature.feature === name);
    return row ? [row] : [];
  });

  const charts = useMemo(() => {
    const tooltip = getLabTooltipStyle(theme);
    const outcomes: EChartsOption = {
      tooltip: { ...tooltip, trigger: "axis", valueFormatter: (value) => `${number(Number(value), 1)}%` },
      legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 10, textStyle: { color: palette.textSecondary, fontSize: 10 } },
      grid: { top: 32, bottom: 4, left: 0, right: 0 },
      xAxis: { type: "value", min: 0, max: 100, show: false },
      yAxis: { type: "category", data: ["Mùa đủ trận"], show: false },
      series: [
        { name: "Nhà thắng", color: palette.emerald, text: theme === "dark" ? palette.canvas : palette.textPrimary, value: home },
        { name: "Hòa", color: palette.amber, text: theme === "dark" ? palette.canvas : palette.textPrimary, value: draw },
        { name: "Khách thắng", color: palette.violet, text: theme === "dark" ? palette.canvas : palette.surface, value: away },
      ].map((row) => ({ name: row.name, type: "bar" as const, stack: "outcomes", barWidth: 32, itemStyle: { color: row.color }, label: { show: true, position: "inside" as const, color: row.text, fontFamily: CHART_FONT_MONO, fontSize: 11, formatter: `${number(row.value, 1)}%` }, data: [row.value] })),
    };
    const goals: EChartsOption = {
      tooltip: { ...tooltip, trigger: "axis", valueFormatter: (value) => `${number(Number(value), 2)} bàn / trận` },
      grid: { top: 12, left: 30, right: 14, bottom: 30 },
      xAxis: { type: "category", data: complete.map((row) => row.season), boundaryGap: false, axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: palette.textMuted, fontSize: 9, fontFamily: CHART_FONT_MONO, interval: Math.max(0, Math.ceil(complete.length / 4) - 1) } },
      yAxis: { type: "value", min: 0, splitNumber: 2, axisLabel: { color: palette.textMuted, fontSize: 9 }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: [{ name: "Tổng bàn / trận", type: "line", showSymbol: false, lineStyle: { width: 2.5 }, itemStyle: { color: palette.violet }, areaStyle: { color: palette.violet, opacity: 0.08 }, data: complete.map((row) => ({ value: row.avg_total_goals, symbol: "circle", symbolSize: row.season === peak?.season ? 8 : 3, itemStyle: { color: row.season === peak?.season ? palette.emerald : palette.violet } })) }],
    };
    return { outcomes, goals };
  }, [theme, palette, home, draw, away, complete, peak]);

  if (queries.some((query) => query.isLoading)) return <LoadingSkeleton rows={2} />;
  const error = queries.find((query) => query.isError);
  if (error) return <ErrorBanner message={(error.error as Error).message} onRetry={() => { queries.forEach((query) => void query.refetch()); }} />;
  if (!history || !featureData || !matches) return null;

  return (
    <section className="dash-card overflow-hidden" aria-labelledby="eda-highlights-title">
      <div className="dash-card-header flex-wrap gap-3">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-info-ink"><BookOpen size={12} aria-hidden="true" /> Bắt đầu từ những câu hỏi về dữ liệu</p>
          <h2 id="eda-highlights-title" className="text-xl font-semibold tracking-tight text-ink">Những điều đáng chú ý về Ngoại hạng Anh</h2>
          <p className="dash-card-subtitle">Toàn cảnh lịch sử: sân nhà có lợi thế không, bàn thắng thay đổi ra sao và dữ liệu còn thiếu ở đâu?</p>
        </div>
        <Badge tone="info">Toàn lịch sử · {number(history.seasons.length)} mùa</Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2">
        <article className="min-w-0 border-b border-hairline p-5 md:border-r sm:p-6">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-positive-ink">Lợi thế sân nhà</p>
          <h3 className="mt-2 text-base font-semibold text-ink">Đội chủ nhà có tỷ lệ thắng cao hơn</h3>
          <p className="mt-4 font-mono text-4xl font-semibold tabular-nums tracking-tight text-positive-ink">{homeEdge >= 0 ? "+" : ""}{number(homeEdge, 1)}<span className="ml-2 font-sans text-xs font-medium tracking-normal text-ink-muted">điểm phần trăm</span></p>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">Trong <strong className="text-ink">{number(matches)} trận của {complete.length} mùa đủ dữ liệu</strong>, chủ nhà thắng {number(home, 1)}%, còn đội khách thắng {number(away, 1)}%. Chủ nhà cũng ghi nhiều hơn trung bình {number(mean("avg_home_goals") - mean("avg_away_goals"), 2)} bàn mỗi trận.</p>
          <div className="mt-3"><EChartBase option={charts.outcomes} height={78} ariaLabel="Tỷ lệ chủ nhà thắng, hòa và đội khách thắng trên các mùa đủ trận" /></div>
          {reversed.length ? <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">Riêng {reversed.map((row) => `mùa ${row.season}, tỷ lệ thắng của đội khách cao hơn ${number(Math.abs(row.home_adv_pct), 1)} điểm phần trăm`).join("; ")}. Dữ liệu này chưa cho biết nguyên nhân.</p> : null}
        </article>

        <article className="min-w-0 border-b border-hairline p-5 sm:p-6">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-info-ink">Xu hướng bàn thắng</p>
          <h3 className="mt-2 text-base font-semibold text-ink">Mùa nào có nhiều bàn thắng nhất?</h3>
          <p className="mt-4 font-mono text-4xl font-semibold tabular-nums tracking-tight text-info-ink">{number(peak?.avg_total_goals ?? 0, 2)}<span className="ml-2 font-sans text-xs font-medium tracking-normal text-ink-muted">bàn / trận</span></p>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">Đây là mức trung bình của mùa <strong className="text-ink">{peak?.season}</strong>. Mùa {low?.season} có ít bàn nhất, với {number(low?.avg_total_goals ?? 0, 2)} bàn mỗi trận. Các mùa trong biểu đồ đều có đủ 380 trận.</p>
          <div className="mt-3"><EChartBase option={charts.goals} height={114} ariaLabel="Nhịp ghi bàn trên từng mùa Premier League đủ 380 trận" /></div>
        </article>

        <article className="min-w-0 border-b border-hairline p-5 md:border-r md:border-b-0 sm:p-6">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-warning-ink">Độ phủ dữ liệu</p>
          <h3 className="mt-2 text-base font-semibold text-ink">Nhiều trận lịch sử chưa có chỉ số xG</h3>
          <p className="mt-4 font-mono text-4xl font-semibold tabular-nums tracking-tight text-warning-ink">{xg ? number(100 - xg.coverage_pct, 1) : "—"}<span className="ml-2 font-sans text-xs font-medium tracking-normal text-ink-muted">% trận thiếu chỉ số xG gần đây</span></p>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">Chỉ <strong className="text-ink">{number(xg?.n_valid ?? 0)} trong {number(featureData.n_matches)} trận</strong> có đủ dữ liệu để tính chênh lệch xG gần đây. Nhiều mùa cũ chưa được thu thập chỉ số này; ô trống không đồng nghĩa với số 0.</p>
          <div className="mt-5 divide-y divide-hairline">
            {["elo_diff", "diff_xg5", "diff_possession5"].map((key) => featureData.features.find((row) => row.feature === key)).filter((row) => row !== undefined).map((row) => <div key={row.feature} className="flex items-start justify-between gap-3 py-2.5 text-xs"><span className="text-ink-secondary">{row.label}</span><span className="shrink-0 font-mono tabular-nums text-ink">{number(row.coverage_pct, 1)}% có dữ liệu</span></div>)}
          </div>
        </article>

        <article className="min-w-0 p-5 sm:p-6">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-info-ink">So sánh có cùng cơ sở</p>
          <h3 className="mt-2 text-base font-semibold text-ink">Đổi tập trận có thể làm đổi cả nhận xét</h3>
          <p className="mt-4 font-mono text-4xl font-semibold tabular-nums tracking-tight text-ink">{number(featureData.common_n)}<span className="ml-2 font-sans text-xs font-medium tracking-normal text-ink-muted">trận đủ dữ liệu để so sánh</span></p>
          <p className="mt-2 text-xs leading-relaxed text-ink-secondary">Tập này có đủ {featureData.features.length} chỉ số đại diện, nhưng chỉ chiếm {number(featureData.n_matches ? 100 * featureData.common_n / featureData.n_matches : 0, 1)}% số trận đang có. Các hệ số dưới đây đều dùng cùng những trận ấy. Kết quả trên mẫu đủ chỉ số có thể khác toàn lịch sử, vì nhiều thống kê chỉ có ở các mùa gần đây.</p>
          <div className="mt-4 divide-y divide-hairline" aria-label="Tương quan các biến trên mẫu chung">
            {core.map((row) => <div key={row.feature} className="flex items-start justify-between gap-3 py-2 text-xs"><span className="text-ink-secondary">{row.label}</span><span className="shrink-0 font-mono tabular-nums text-info-ink">{row.rho_common === null ? "Chưa đủ mẫu" : `${row.rho_common > 0 ? "+" : ""}${number(row.rho_common, 3)}`}</span></div>)}
          </div>
        </article>
      </div>

      <div className="flex flex-col gap-3 border-t border-hairline px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="max-w-3xl text-[11px] leading-relaxed text-ink-muted">Tổng quan này dùng toàn bộ lịch sử đang nạp; các phân tích bên dưới dùng mùa bạn chọn. Mỗi kết luận cần được đọc cùng phạm vi, số trận và độ đầy đủ của dữ liệu. Các mối liên hệ quan sát được chưa cho biết nguyên nhân.</p>
        <button type="button" onClick={() => setActiveTab("overview")} className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start text-xs font-semibold text-positive-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4">Xem diễn biến qua mùa và từng CLB<ArrowRight size={13} aria-hidden="true" /></button>
      </div>
    </section>
  );
}
