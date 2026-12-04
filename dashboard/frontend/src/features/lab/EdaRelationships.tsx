"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";

const number = (value: number, digits = 0) => value.toLocaleString("vi-VN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (value: number | null) => value === null ? "Chưa tính được" : `${number(value, 1)}%`;
const signed = (value: number | null) => value === null ? "—" : `${value > 0 ? "+" : ""}${number(value, 1)}`;
const gap = (high: number | null, low: number | null) => high === null || low === null ? null : high - low;
const LABELS: Record<string, string> = { diff_points5: "Điểm gần đây", h2h_home_points: "Lịch sử đối đầu", diff_xg5: "xG gần đây" };

export function EdaRelationships({ season: seasonProp }: { season?: string } = {}) {
  const theme = useDashboardStore((s) => s.theme);
  const storeSeason = useDashboardStore((s) => s.season);
  const activeSeason = seasonProp ?? storeSeason;
  const [selected, setSelected] = useState("diff_points5");
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const query = useQuery({
    queryKey: ["eda-features", activeSeason],
    queryFn: () => forecastApi.getEdaFeatures({ season: activeSeason }),
    placeholderData: keepPreviousData,
    enabled: Boolean(activeSeason),
  });
  const data = query.data;
  const outcomes = useMemo(() => (data?.elo_outcomes ?? []).filter((row) => row.n_matches > 0), [data]);
  const comparisons = useMemo(() => data?.conditional_comparisons ?? [], [data]);
  const active = comparisons.find((row) => row.feature === selected) ?? comparisons[0];

  const outcomeOption = useMemo<EChartsOption>(() => ({
    aria: { enabled: true, label: { description: `Tỷ lệ kết quả theo chênh lệch Elo trước trận. ${outcomes.map((row) => `${row.label}: ${number(row.n_matches)} trận; nhà thắng ${pct(row.home_win_pct)}, hòa ${pct(row.draw_pct)}, khách thắng ${pct(row.away_win_pct)}.`).join(" ")}` } },
    tooltip: { ...getLabTooltipStyle(theme), trigger: "axis", axisPointer: { type: "shadow" }, formatter: (params: unknown) => {
      const points = params as { dataIndex: number }[];
      const row = outcomes[points[0]?.dataIndex ?? -1];
      return row ? `<strong>${escapeHtml(row.label)}</strong><br/>${number(row.n_matches)} trận<br/>Nhà thắng: ${pct(row.home_win_pct)}<br/>Hòa: ${pct(row.draw_pct)}<br/>Khách thắng: ${pct(row.away_win_pct)}<br/>Hiệu số bàn nhà − khách TB: ${signed(row.avg_goal_diff)}` : "";
    } },
    legend: { top: 0, left: 0, textStyle: { color: palette.textSecondary, fontSize: 11 }, itemWidth: 12, itemHeight: 9 },
    grid: { top: 42, left: 126, right: 20, bottom: 34 },
    xAxis: { type: "value", min: 0, max: 100, splitNumber: 4, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10, formatter: "{value}%" }, splitLine: { lineStyle: { color: palette.hairline } } },
    yAxis: { type: "category", inverse: true, data: outcomes.map((row) => row.label), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: palette.textSecondary, width: 114, overflow: "break", fontSize: 11, interval: 0 } },
    series: [
      { name: "Nhà thắng", key: "home_win_pct" as const, color: palette.emerald },
      { name: "Hòa", key: "draw_pct" as const, color: palette.amber },
      { name: "Khách thắng", key: "away_win_pct" as const, color: palette.violet },
    ].map((series) => ({ name: series.name, type: "bar" as const, stack: "outcome", barMaxWidth: 27, itemStyle: { color: series.color }, data: outcomes.map((row) => row[series.key]) })),
  }), [outcomes, palette, theme]);

  const comparisonOption = useMemo<EChartsOption>(() => ({
    aria: { enabled: true, label: { description: `Chênh lệch tỷ lệ nhà thắng giữa nhóm chỉ số cao và thấp. ${comparisons.map((row) => `${LABELS[row.feature] ?? row.label}: toàn mẫu ${signed(gap(row.all_high_home_pct, row.all_low_home_pct))} điểm phần trăm; hai đội gần Elo ${signed(gap(row.balanced_high_home_pct, row.balanced_low_home_pct))} điểm phần trăm.`).join(" ")}` } },
    tooltip: { ...getLabTooltipStyle(theme), trigger: "axis", axisPointer: { type: "shadow" }, formatter: (params: unknown) => {
      const points = params as { dataIndex: number }[];
      const row = comparisons[points[0]?.dataIndex ?? -1];
      if (!row) return "";
      return `<strong>${escapeHtml(row.label)}</strong><br/>Tỷ lệ nhà thắng: nhóm cao trừ nhóm thấp<br/>Toàn mẫu hợp lệ: ${signed(gap(row.all_high_home_pct, row.all_low_home_pct))} điểm %<br/>n thấp / cao: ${number(row.all_low_n)} / ${number(row.all_high_n)}<br/>Hai đội gần Elo: ${signed(gap(row.balanced_high_home_pct, row.balanced_low_home_pct))} điểm %<br/>n thấp / cao: ${number(row.balanced_low_n)} / ${number(row.balanced_high_n)}`;
    } },
    legend: { top: 0, left: 0, textStyle: { color: palette.textSecondary, fontSize: 10 }, itemWidth: 12, itemHeight: 9 },
    grid: { top: 48, left: 98, right: 40, bottom: 57 },
    xAxis: { type: "value", name: "Chênh lệch tỷ lệ nhà thắng (điểm %)", nameLocation: "middle", nameGap: 32, nameTextStyle: { color: palette.textMuted, fontSize: 10 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10, hideOverlap: true }, splitLine: { lineStyle: { color: palette.hairline } } },
    yAxis: { type: "category", inverse: true, data: comparisons.map((row) => LABELS[row.feature] ?? row.label), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: palette.textSecondary, width: 87, overflow: "break", fontSize: 11 } },
    series: [
      { name: "Toàn mẫu hợp lệ", type: "bar", barMaxWidth: 14, itemStyle: { color: palette.neutral }, data: comparisons.map((row) => gap(row.all_high_home_pct, row.all_low_home_pct)) },
      { name: "Hai đội gần Elo", type: "bar", barMaxWidth: 14, itemStyle: { color: palette.emerald }, data: comparisons.map((row) => gap(row.balanced_high_home_pct, row.balanced_low_home_pct)), markLine: { silent: true, symbol: "none", lineStyle: { color: palette.borderStrong, type: "solid" }, label: { show: false }, data: [{ xAxis: 0 }] } },
    ],
  }), [comparisons, palette, theme]);

  if (query.isLoading) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !data) return <ErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  if (!data) return null;
  const left = outcomes[0], right = outcomes[outcomes.length - 1];
  return <section className="dash-card overflow-hidden" aria-busy={query.isFetching}>
    <div className="dash-card-header flex-wrap gap-3"><div><h2 className="text-lg font-semibold text-ink">Sức mạnh, phong độ và kết quả liên hệ với nhau thế nào?</h2><p className="dash-card-subtitle">Nhìn mối liên hệ chung, rồi thử so sánh trong những trận có hai đội gần sức hơn.</p></div><Badge tone="neutral">{data.season === "all" ? "Toàn bộ lịch sử" : `Mùa ${data.season}`}</Badge></div>
    <div className="grid grid-cols-1 divide-y divide-hairline xl:grid-cols-2 xl:divide-x xl:divide-y-0">
      <article className="min-w-0 p-4 sm:p-5">
        <h3 className="text-base font-semibold text-ink">Chênh lệch sức mạnh đi cùng kết quả ra sao?</h3>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">Elo được tính từ kết quả EPL trước mỗi trận. Chia theo Elo nhà − khách giúp xem tỷ lệ thắng, hòa, thua thay đổi thế nào giữa các nhóm.</p>
        {outcomes.length ? <EChartBase option={outcomeOption} height={330} ariaLabel="Tỷ lệ nhà thắng, hòa và khách thắng theo năm nhóm chênh lệch Elo trước trận" /> : <EmptyState title="Chưa có đủ Elo để chia nhóm" />}
        {left && right && left !== right ? <p className="border-l-2 border-positive-border pl-3 text-sm leading-relaxed text-ink-secondary"><strong className="text-ink">Điều thấy trong dữ liệu: </strong>tỷ lệ nhà thắng là {pct(left.home_win_pct)} ở nhóm “{left.label}” ({number(left.n_matches)} trận), so với {pct(right.home_win_pct)} ở nhóm “{right.label}” ({number(right.n_matches)} trận).</p> : null}
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">Các nhóm có số trận khác nhau. Đây là tỷ lệ đã quan sát trong từng nhóm; không phải xác suất dành cho một trận cụ thể. Elo cũng chỉ là một cách mô tả sức mạnh từ lịch sử.</p>
        <details className="mt-3 text-xs leading-relaxed text-ink-muted"><summary className="cursor-pointer font-medium text-ink-secondary">Các nhóm được chia thế nào?</summary><p className="mt-2">Năm khoảng Elo nhà − khách: ≤ −100; trên −100 đến −25; trên −25 đến 25; trên 25 đến 100; trên 100. Trận thiếu Elo được bỏ khỏi phép chia nhóm. Rê chuột vào thanh để xem số trận.</p></details>
      </article>
      <article className="min-w-0 p-4 sm:p-5">
        <h3 className="text-base font-semibold text-ink">Phong độ tốt hay vốn đã là đội mạnh?</h3>
        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">So nhóm có chỉ số cao với nhóm thấp, rồi giữ lại các trận có |Elo nhà − khách| ≤ 50. Cách nhìn này giúp kiểm tra xem khác biệt ban đầu có gắn với chênh lệch sức mạnh hay không.</p>
        {comparisons.length ? <EChartBase option={comparisonOption} height={330} ariaLabel="Chênh lệch tỷ lệ nhà thắng giữa nhóm chỉ số cao và thấp, trước và sau khi giới hạn chênh lệch Elo" /> : <EmptyState title="Mẫu hiện tại chưa tách được nhóm cao và thấp" description="Có thể chỉ số có quá ít giá trị khác nhau hoặc thiếu dữ liệu. Thử chọn mùa khác." />}
        {active ? <>
          <label className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">Đọc một trường hợp<select aria-label="Chọn quan hệ để xem số liệu" value={active.feature} onChange={(event) => setSelected(event.target.value)} className="max-w-full rounded-md border border-hairline-strong bg-subtle px-2 py-1.5 text-ink">{comparisons.map((row) => <option key={row.feature} value={row.feature}>{LABELS[row.feature] ?? row.label}</option>)}</select></label>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">Với {LABELS[active.feature]?.toLocaleLowerCase("vi") ?? active.label}, chênh lệch tỷ lệ nhà thắng giữa nhóm cao và thấp là <strong className="text-ink">{signed(gap(active.all_high_home_pct, active.all_low_home_pct))} điểm %</strong> trên mẫu hợp lệ. Khi chỉ xét hai đội gần Elo, chênh lệch là <strong className="text-ink">{signed(gap(active.balanced_high_home_pct, active.balanced_low_home_pct))} điểm %</strong>.</p>
          <details className="mt-3 text-xs text-ink-muted"><summary className="cursor-pointer font-medium text-ink-secondary">Xem ngưỡng chia nhóm và số trận</summary><div className="mt-2 space-y-2 leading-relaxed"><p>Nhóm thấp ≤ {number(active.low_threshold, 3)}; nhóm cao ≥ {number(active.high_threshold, 3)}. Ngưỡng lấy ở một phần ba và hai phần ba phân phối chỉ số trong mẫu hợp lệ, rồi giữ nguyên cho cả hai phép so sánh. Phần giữa không tham gia so sánh.</p><p>Toàn mẫu: thấp {number(active.all_low_n)} trận ({pct(active.all_low_home_pct)} nhà thắng), cao {number(active.all_high_n)} trận ({pct(active.all_high_home_pct)}). Elo chênh TB: {signed(active.all_low_elo_mean)} và {signed(active.all_high_elo_mean)}.</p><p>Gần Elo: thấp {number(active.balanced_low_n)} trận ({pct(active.balanced_low_home_pct)} nhà thắng), cao {number(active.balanced_high_n)} trận ({pct(active.balanced_high_home_pct)}). Elo chênh TB: {signed(active.balanced_low_elo_mean)} và {signed(active.balanced_high_elo_mean)}.</p><p>{active.feature === "h2h_home_points" ? "Chỉ số đối đầu là điểm trung bình của đội đang làm chủ nhà trong tối đa 5 lần gặp trước." : "Chỉ số là chênh lệch trung bình nhà − khách trong tối đa 5 trận EPL đã quan sát trước trận hiện tại."}</p></div></details>
        </> : null}
        <p className="mt-3 text-xs leading-relaxed text-ink-muted">Giới hạn Elo chưa làm các nhóm giống hệt nhau về mùa, đối thủ hay sân đấu. Đây là so sánh mô tả; chưa đủ để khẳng định nguyên nhân. Mỗi chỉ số dùng mẫu hợp lệ riêng, nên không dùng độ dài thanh để xếp hạng các chỉ số.</p>
      </article>
    </div>
  </section>;
}
