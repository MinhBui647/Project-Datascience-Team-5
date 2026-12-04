"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { Search } from "lucide-react";
import type { EdaFeaturesResponse } from "@/types/eda";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getHeatmapLabelColor, getLabPalette, getLabTooltipStyle } from "@/components/charts/chartTheme";
import { EmptyState } from "@/components/ui/EmptyState";

const number = (n: number) => n.toLocaleString("vi-VN");
const signed = (n: number | null) => n === null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(2)}`;
const shortLabels: Record<string, string> = { elo_diff: "Elo", diff_points5: "Điểm 5", diff_ppg: "Điểm/trận", diff_goals_for5: "Bàn 5", diff_xg5: "xG 5", diff_possession5: "Giữ bóng", position_diff: "Thứ hạng", h2h_home_points: "Đối đầu" };

export function EdaFeatureCatalogue({ data, sample }: { data: EdaFeaturesResponse; sample: "available" | "common" }) {
  const theme = useDashboardStore((s) => s.theme);
  const expert = useDashboardStore((s) => s.audienceMode === "expert");
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [page, setPage] = useState(0);
  const groups = useMemo(() => data.catalogue_groups ?? [], [data.catalogue_groups]);
  const catalogue = useMemo(() => data.catalogue ?? [], [data.catalogue]);
  const effectiveGroup = groups.some((row) => row.group === group) ? group : "all";
  const filtered = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("vi");
    return catalogue.filter((row) => (effectiveGroup === "all" || row.group === effectiveGroup) && (!needle || `${row.label} ${row.feature} ${row.definition} ${row.group}`.toLocaleLowerCase("vi").includes(needle)));
  }, [catalogue, effectiveGroup, search]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / 12) - 1));
  const sortedGroups = useMemo(() => [...groups].sort((a, b) => b.coverage_pct - a.coverage_pct), [groups]);
  const coverageOption = useMemo<EChartsOption>(() => ({
    aria: { enabled: true },
    tooltip: { ...getLabTooltipStyle(theme), formatter: (params: unknown) => {
      const row = sortedGroups[(params as { dataIndex: number }).dataIndex];
      return row ? `<strong>${escapeHtml(row.group)}</strong><br/>${row.n_features} đặc trưng<br/>Độ phủ trung bình: ${row.coverage_pct.toFixed(1)}%<br/>Mỗi biến tính trên ${number(data.n_matches)} trận đang chọn.` : "";
    } },
    grid: { top: 8, left: 155, right: 43, bottom: 30 },
    xAxis: { type: "value", min: 0, max: 100, splitNumber: 2, axisLabel: { color: palette.textMuted, formatter: "{value}%", fontSize: 10 }, splitLine: { lineStyle: { color: palette.hairline } } },
    yAxis: { type: "category", inverse: true, data: sortedGroups.map((row) => row.group.replace(/^Phong độ /, "").replace(/^Bối cảnh /, "")), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: palette.textSecondary, width: 140, overflow: "break", fontSize: 11, interval: 0 } },
    series: [{ name: "Độ phủ trung bình", type: "bar", barMaxWidth: 12, showBackground: true, backgroundStyle: { color: palette.subtle, borderRadius: 3 }, itemStyle: { color: palette.emerald, borderRadius: 3 }, data: sortedGroups.map((row) => ({ value: row.coverage_pct, itemStyle: { color: row.coverage_pct >= 80 ? palette.emerald : palette.amber } })), label: { show: true, position: "right", color: palette.textSecondary, fontSize: 10, fontFamily: CHART_FONT_MONO, formatter: (p: { value?: unknown }) => `${Number(p.value).toFixed(0)}%` } }],
  }), [data.n_matches, palette, sortedGroups, theme]);

  const axes = useMemo(() => data.correlation_features ?? [], [data.correlation_features]);
  const usableCells = useMemo(() => (data.correlation_matrix ?? []).filter((cell) =>
    axes.findIndex((a) => a.feature === cell.x) > axes.findIndex((a) => a.feature === cell.y)
    && (sample === "common" ? cell.rho_common : cell.rho_available) !== null), [axes, data.correlation_matrix, sample]);
  const strongest = usableCells.reduce<typeof usableCells[number] | undefined>((best, row) => !best || Math.abs((sample === "common" ? row.rho_common : row.rho_available) ?? 0) > Math.abs((sample === "common" ? best.rho_common : best.rho_available) ?? 0) ? row : best, undefined);
  const correlationOption = useMemo<EChartsOption>(() => ({
    aria: { enabled: true },
    tooltip: { ...getLabTooltipStyle(theme), formatter: (params: unknown) => {
      const cell = usableCells[(params as { dataIndex: number }).dataIndex];
      if (!cell) return "";
      const label = (key: string) => escapeHtml(axes.find((a) => a.feature === key)?.label ?? key);
      return `<strong>${label(cell.x)}</strong><br/>${label(cell.y)}<br/>${expert ? "Spearman ρ" : "Hệ số liên hệ"}: ${signed(sample === "common" ? cell.rho_common : cell.rho_available)}<br/>${number(sample === "common" ? cell.n_common : cell.n_available)} trận có cả hai chỉ số`;
    } },
    grid: { top: 15, left: 80, right: 12, bottom: 90 },
    xAxis: { type: "category", data: axes.map((row) => shortLabels[row.feature] ?? row.label), axisLabel: { color: palette.textSecondary, fontSize: 10, interval: 0, rotate: 45 }, axisLine: { show: false }, axisTick: { show: false }, splitArea: { show: false } },
    yAxis: { type: "category", inverse: true, data: axes.map((row) => shortLabels[row.feature] ?? row.label), axisLabel: { color: palette.textSecondary, fontSize: 10 }, axisLine: { show: false }, axisTick: { show: false } },
    visualMap: { min: -1, max: 1, show: true, orient: "horizontal", left: "center", bottom: 0, itemWidth: 10, itemHeight: 100, text: ["Cùng chiều", "Ngược chiều"], textStyle: { color: palette.textMuted, fontSize: 10 }, inRange: { color: [palette.violet, palette.subtle, palette.emerald] } },
    series: [{ name: "Mối liên hệ giữa hai chỉ số", type: "heatmap", data: usableCells.map((cell) => {
      const rho = (sample === "common" ? cell.rho_common : cell.rho_available)!;
      return { value: [axes.findIndex((a) => a.feature === cell.x), axes.findIndex((a) => a.feature === cell.y), rho], label: { color: getHeatmapLabelColor(Math.abs(rho), theme) } };
    }), itemStyle: { borderWidth: 2, borderColor: palette.surface }, label: { show: true, fontSize: 10, fontFamily: CHART_FONT_MONO, formatter: (params: { value?: unknown }) => Number((params.value as number[])[2]).toFixed(1) }, emphasis: { itemStyle: { borderColor: palette.textSecondary, borderWidth: 2 } } }],
  }), [axes, expert, palette, sample, theme, usableCells]);

  if (!catalogue.length) return null;
  return <div className="space-y-6 border-t border-hairline pt-5">
    <div className="grid min-w-0 grid-cols-1 gap-7 xl:grid-cols-2">
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-ink">Nhóm nào có đủ dữ liệu để phân tích?</h4>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">Thanh càng dài, nhóm càng ít thiếu dữ liệu. Màu vàng đánh dấu độ phủ dưới 80% để bạn lưu ý khi chọn biến.</p>
        <EChartBase option={coverageOption} height={Math.max(390, groups.length * 30 + 40)} ariaLabel="Độ phủ trung bình của toàn bộ nhóm đặc trưng bóng đá" />
        <p className="text-[11px] leading-relaxed text-ink-muted">Trung bình độ phủ của từng biến trong nhóm; không phải tỷ lệ trận có đủ cả nhóm. Đây là mức độ đầy đủ, không phải chất lượng dự báo.</p>
      </div>
      <div className="min-w-0 xl:border-l xl:border-hairline xl:pl-6">
        <h4 className="text-sm font-semibold text-ink">Những chỉ số nào có thể trùng thông tin?</h4>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">Mỗi ô so sánh một cặp chỉ số. Giá trị gần +1 hoặc −1 cho thấy chúng có xu hướng biến động cùng nhau hoặc ngược nhau rõ rệt.</p>
        {usableCells.length ? <EChartBase option={correlationOption} height={390} ariaLabel="Ma trận tương quan giữa tám đặc trưng đại diện, chỉ hiển thị mỗi cặp một lần" /> : <div className="py-8"><EmptyState title="Chưa đủ dữ liệu để so sánh từng cặp" description="Chuyển sang Dữ liệu sẵn có hoặc chọn mùa khác." /></div>}
        {strongest ? <p className="mt-3 border-l-2 border-info-mark pl-3 text-xs leading-relaxed text-ink-secondary"><strong className="text-ink">Cặp liên hệ rõ nhất trong 8 biến đang xem: </strong>{shortLabels[strongest.x]} và {shortLabels[strongest.y]} ({signed(sample === "common" ? strongest.rho_common : strongest.rho_available)}). Hãy kiểm tra thông tin bổ sung trước khi đưa cả hai vào mô hình.</p> : null}
        <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">{sample === "common" ? `Dùng cùng ${number(data.common_n)} trận đủ 17 biến đại diện.` : "Mỗi ô dùng những trận có cả hai chỉ số; số trận có thể khác nhau, xem trong tooltip."} Ô không hiển thị gồm các cặp lặp lại, tự so sánh hoặc chưa tính được hệ số.</p>
      </div>
    </div>

    <div className="border-t border-hairline pt-5">
      <h4 className="text-sm font-semibold text-ink">Khám phá toàn bộ danh mục đặc trưng bóng đá</h4>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">{catalogue.length} đặc trưng thuộc {groups.length} nhóm, đối chiếu từ danh mục ứng viên trong báo cáo. Các cột định danh và nhãn kết quả không được tính là đặc trưng.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-hairline-strong bg-subtle px-3 py-2"><Search size={15} className="shrink-0 text-ink-muted" /><input aria-label="Tìm đặc trưng" placeholder="Tìm tên, mã hoặc nội dung đặc trưng…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} className="min-w-0 w-full bg-transparent text-xs text-ink outline-none" /></label>
        <select aria-label="Nhóm trong danh mục đặc trưng" value={effectiveGroup} onChange={(event) => { setGroup(event.target.value); setPage(0); }} className="min-w-0 rounded-md border border-hairline-strong bg-subtle px-3 py-2 text-xs text-ink sm:max-w-64"><option value="all">Tất cả {groups.length} nhóm</option>{groups.map((row) => <option key={row.group} value={row.group}>{row.group} ({row.n_features})</option>)}</select>
      </div>
      <div className="mt-3 divide-y divide-hairline">
        {filtered.slice(currentPage * 12, currentPage * 12 + 12).map((row) => <details key={row.feature} className="group py-3">
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
            <div className="min-w-0 flex-1 basis-48"><p className="text-xs font-medium text-ink">{row.label}</p><p className="mt-1 text-[11px] text-ink-muted">{row.group}{expert ? ` · ${row.feature}` : ""}</p></div>
            <div className="flex shrink-0 items-center gap-5 text-right font-mono tabular-nums"><div><p className="text-xs text-ink">{row.coverage_pct.toFixed(1)}%</p><p className="mt-1 font-sans text-[10px] text-ink-muted">{number(row.n_valid)} trận</p></div><div className="w-16"><p className="text-xs text-info-ink">{row.numeric ? signed(row.rho_goal_diff) : "Chuỗi"}</p><p className="mt-1 font-sans text-[10px] text-ink-muted">{row.numeric ? "Liên hệ" : "Mô tả"}</p></div></div>
          </summary>
          <div className="mt-3 space-y-2 border-l-2 border-hairline-strong pl-3 text-xs leading-relaxed text-ink-secondary"><p>{row.definition}</p><p><strong>Mã biến:</strong> <span className="break-all font-mono">{row.feature}</span></p>{row.decision ? <p><strong>Gợi ý từ báo cáo:</strong> {row.decision}</p> : null}{row.caution ? <p><strong>Khi sử dụng:</strong> {row.caution}</p> : null}{!row.available ? <p>Chưa có cột này trong bảng dữ liệu đang nạp.</p> : null}</div>
        </details>)}
      </div>
      {!filtered.length ? <p className="py-6 text-sm text-ink-muted">Không tìm thấy đặc trưng phù hợp. Thử đổi từ khóa hoặc nhóm.</p> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3 text-xs text-ink-muted"><span>{filtered.length ? `${currentPage * 12 + 1}–${Math.min((currentPage + 1) * 12, filtered.length)}` : "0"} / {filtered.length} đặc trưng</span><div className="flex gap-2"><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded-md border border-hairline-strong px-3 py-1.5 text-ink-secondary disabled:opacity-40">Trang trước</button><button type="button" disabled={(currentPage + 1) * 12 >= filtered.length} onClick={() => setPage(currentPage + 1)} className="rounded-md border border-hairline-strong px-3 py-1.5 text-ink-secondary disabled:opacity-40">Trang sau</button></div></div>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">Hệ số trong danh mục dùng dữ liệu hợp lệ riêng của từng biến, so với hiệu số bàn cùng trận; số mẫu khác nhau nên không dùng bảng này để kết luận biến nào tốt nhất. Bấm vào tên để xem định nghĩa và lưu ý.</p>
    </div>
  </div>;
}
