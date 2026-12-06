"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EChartsOption } from "echarts";
import { Search } from "lucide-react";
import type { EdaFeaturesResponse } from "@/types/eda";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle, getReadableTextOnBg, interpolateHex } from "@/components/charts/chartTheme";

const CORR_STOPS_DARK = ["#6D28D9", "#192230", "#065F46"] as const;
const CORR_STOPS_LIGHT = ["#6D28D9", "#F1F5F9", "#065F46"] as const;
import { EmptyState } from "@/components/ui/EmptyState";

const number = (n: number) => n.toLocaleString("vi-VN");
const signed = (n: number | null) => n === null ? "—" : `${n > 0 ? "+" : ""}${n.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortLabels: Record<string, string> = { elo_diff: "Elo", diff_points5: "Điểm TB", diff_ppg: "Điểm/trận mùa", diff_goals_for5: "Bàn ghi TB", diff_xg5: "xG TB", diff_possession5: "Giữ bóng TB", position_diff: "Thứ hạng", h2h_home_points: "Đối đầu" };
const descriptiveCaution = (text: string) => text
  .replace("Chuỗi không phải biến số; cần mã hóa có chủ đích nếu dùng trong mô hình.", "Chuỗi mô tả kết quả và không được tính hệ số tương quan.")
  .replace("; không mặc định dùng đồng thời cả ba cột trong mô hình.", "; ba cột có quan hệ đại số với nhau.");

export function EdaFeatureCatalogue({ data, sample }: { data: EdaFeaturesResponse; sample: "available" | "common" }) {
  const theme = useDashboardStore((s) => s.theme);
  const expert = useDashboardStore((s) => s.audienceMode === "expert");
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [page, setPage] = useState(0);
  const [correlationOpen, setCorrelationOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const check = () => {
      const w = wrapRef.current?.clientWidth ?? (typeof window !== "undefined" ? window.innerWidth : 1024);
      setIsNarrow(w < 560);
    };
    check();
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", check);
      return () => window.removeEventListener("resize", check);
    }
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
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
      return row ? `<strong>${escapeHtml(row.group)}</strong><br/>${row.n_features} đặc trưng<br/>Độ phủ trung bình: ${row.coverage_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%<br/>Mỗi biến tính trên ${number(data.n_matches)} trận đang chọn.` : "";
    } },
    grid: { top: 8, left: isNarrow ? 128 : 156, right: 48, bottom: 32 },
    xAxis: { type: "value", min: 0, max: 100, splitNumber: 2, axisLabel: { color: palette.textMuted, formatter: "{value}%", fontSize: 12 }, splitLine: { lineStyle: { color: palette.hairline } } },
    yAxis: { type: "category", inverse: true, data: sortedGroups.map((row) => row.group.replace(/^Phong độ /, "").replace(/^Bối cảnh /, "")), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: palette.textSecondary, width: isNarrow ? 118 : 144, overflow: "break", fontSize: 12, interval: 0 } },
    series: [{ name: "Độ phủ trung bình", type: "bar", barMaxWidth: 12, showBackground: true, backgroundStyle: { color: palette.subtle, borderRadius: 3 }, itemStyle: { color: palette.emerald, borderRadius: 3 }, data: sortedGroups.map((row) => ({ value: row.coverage_pct, itemStyle: { color: row.coverage_pct >= 80 ? palette.emerald : palette.amber } })), label: { show: true, position: "right", color: palette.textSecondary, fontSize: 12, fontFamily: CHART_FONT_MONO, formatter: (p: { value?: unknown }) => `${Number(p.value).toFixed(0)}%` } }],
  }), [data.n_matches, isNarrow, palette, sortedGroups, theme]);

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
    grid: { top: 15, left: 96, right: 12, bottom: 96 },
    xAxis: { type: "category", data: axes.map((row) => shortLabels[row.feature] ?? row.label), axisLabel: { color: palette.textSecondary, fontSize: 12, interval: 0, rotate: 45 }, axisLine: { show: false }, axisTick: { show: false }, splitArea: { show: false } },
    yAxis: { type: "category", inverse: true, data: axes.map((row) => shortLabels[row.feature] ?? row.label), axisLabel: { color: palette.textSecondary, fontSize: 12 }, axisLine: { show: false }, axisTick: { show: false } },
    visualMap: { min: -1, max: 1, show: true, orient: "horizontal", left: "center", bottom: 0, itemWidth: 10, itemHeight: 100, text: ["Cùng chiều", "Ngược chiều"], textStyle: { color: palette.textMuted, fontSize: 12 }, inRange: { color: [...(theme === "dark" ? CORR_STOPS_DARK : CORR_STOPS_LIGHT)] } },
    series: [{ name: "Mối liên hệ giữa hai chỉ số", type: "heatmap", data: usableCells.map((cell) => {
      const rho = (sample === "common" ? cell.rho_common : cell.rho_available)!;
      const corrStops = theme === "dark" ? CORR_STOPS_DARK : CORR_STOPS_LIGHT;
      return { value: [axes.findIndex((a) => a.feature === cell.x), axes.findIndex((a) => a.feature === cell.y), rho], label: { color: getReadableTextOnBg(interpolateHex(corrStops, (rho + 1) / 2), theme) } };
    }), itemStyle: { borderWidth: 2, borderColor: palette.surface }, label: { show: true, fontSize: 12, fontFamily: CHART_FONT_MONO, formatter: (params: { value?: unknown }) => Number((params.value as number[])[2]).toFixed(1) }, emphasis: { itemStyle: { borderColor: palette.textSecondary, borderWidth: 2 } } }],
  }), [axes, expert, palette, sample, theme, usableCells]);

  if (!catalogue.length) return null;
  return <div ref={wrapRef} className="space-y-6 border-t border-hairline pt-5">
    <div className="min-w-0 space-y-5">
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-ink">Độ phủ dữ liệu theo nhóm đặc trưng</h4>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">Màu vàng đánh dấu nhóm phủ dưới 80% trên số trận đang chọn.</p>
        <EChartBase option={coverageOption} height={Math.max(410, groups.length * 32 + 44)} ariaLabel="Độ phủ trung bình của toàn bộ nhóm đặc trưng bóng đá" />
        <p className="text-xs leading-relaxed text-ink-muted">Trung bình độ phủ từng biến trên {number(data.n_matches)} trận (độ phủ cả nhóm có thể thấp hơn).</p>
      </div>
      <details className="min-w-0 border-t border-hairline pt-4" onToggle={(event) => setCorrelationOpen(event.currentTarget.open)}>
        <summary className="inline-flex min-h-[44px] md:min-h-[28px] cursor-pointer items-center text-sm font-semibold text-ink">Xem ma trận liên hệ giữa {axes.length} chỉ số đại diện</summary>
        <p className="mt-1 max-w-[68ch] text-xs leading-relaxed text-ink-muted">Mỗi ô so sánh một cặp chỉ số. Giá trị gần +1 hoặc −1 cho thấy chúng có xu hướng biến động cùng nhau hoặc ngược nhau rõ rệt.</p>
        {correlationOpen ? usableCells.length ? <EChartBase option={correlationOption} height={410} ariaLabel="Ma trận tương quan giữa các chỉ số đại diện, chỉ hiển thị mỗi cặp một lần" /> : <div className="py-8"><EmptyState title="Chưa đủ dữ liệu để so sánh từng cặp" description="Chuyển sang Dữ liệu sẵn có hoặc chọn mùa khác." /></div> : null}
        {strongest ? <p className="mt-3 max-w-[68ch] border-l-2 border-info-mark pl-3 text-xs leading-relaxed text-ink-secondary"><strong className="text-ink">Một cặp có độ lớn hệ số cao trong {axes.length} chỉ số đang xem: </strong>{shortLabels[strongest.x]} và {shortLabels[strongest.y]} ({signed(sample === "common" ? strongest.rho_common : strongest.rho_available)}). Hai chỉ số biến động gần nhau trong mẫu; hệ số này chưa cho biết chúng đo cùng một nội dung hay tác động lẫn nhau.</p> : null}
        <p className="mt-3 max-w-[68ch] text-xs leading-relaxed text-ink-muted">{sample === "common" ? `Dùng cùng ${number(data.common_n)} trận đủ ${data.features.length} biến đại diện.` : "Mỗi ô dùng những trận có cả hai chỉ số; số trận có thể khác nhau, xem trong tooltip."} Ô không hiển thị gồm các cặp lặp lại, tự so sánh hoặc chưa tính được hệ số. Các chỉ số TB gần đây được tính từ tối đa 5 trận EPL trước, không phải tổng của 5 trận.</p>
      </details>
    </div>

    <details className="border-t border-hairline pt-5">
      <summary className="inline-flex min-h-[44px] md:min-h-[28px] cursor-pointer items-center text-sm font-semibold text-ink">Tra cứu {catalogue.length} trường dữ liệu bóng đá · {groups.length} nhóm</summary>
      <p className="mt-2 max-w-[68ch] text-xs leading-relaxed text-ink-muted">Tìm tên, mã và định nghĩa trong danh mục đầy đủ. Các cột định danh và nhãn kết quả được tách khỏi danh mục này.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="flex min-h-[44px] md:min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-hairline-strong bg-subtle px-3"><Search size={15} className="shrink-0 text-ink-muted" /><input aria-label="Tìm đặc trưng" placeholder="Tìm tên, mã hoặc nội dung đặc trưng…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} className="min-h-[44px] md:min-h-9 py-2 min-w-0 w-full bg-transparent text-xs text-ink outline-none" /></label>
        <select aria-label="Nhóm trong danh mục đặc trưng" value={effectiveGroup} onChange={(event) => { setGroup(event.target.value); setPage(0); }} className="min-h-[44px] md:min-h-9 min-w-0 rounded-md border border-hairline-strong bg-subtle px-3 py-2 text-xs text-ink sm:max-w-64"><option value="all">Tất cả {groups.length} nhóm</option>{groups.map((row) => <option key={row.group} value={row.group}>{row.group} ({row.n_features})</option>)}</select>
      </div>
      <div className="mt-3 divide-y divide-hairline">
        {filtered.slice(currentPage * 12, currentPage * 12 + 12).map((row) => <details key={row.feature} className="group py-3">
          <summary className="flex min-h-[44px] md:min-h-0 cursor-pointer list-none flex-wrap items-center justify-between gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current">
            <div className="min-w-0 flex-1 basis-48"><p className="max-w-[68ch] text-xs font-medium text-ink">{row.label}</p><p className="mt-1 max-w-[68ch] text-xs text-ink-muted">{row.group}{expert ? ` · ${row.feature}` : ""}</p></div>
            <div className="flex shrink-0 items-center gap-5 text-right font-mono tabular-nums"><div><p className="text-xs text-ink">{row.coverage_pct.toFixed(1)}%</p><p className="mt-1 font-sans text-xs text-ink-muted">{number(row.n_valid)} / {number(data.n_matches)} trận</p></div><div className="w-16"><p className="text-xs text-info-ink">{row.numeric ? signed(row.rho_goal_diff) : "Chuỗi"}</p><p className="mt-1 font-sans text-xs text-ink-muted">{row.numeric ? "Liên hệ" : "Mô tả"}</p></div></div>
          </summary>
          <div className="mt-3 space-y-2 border-l-2 border-hairline-strong pl-3 text-xs leading-relaxed text-ink-secondary"><p className="max-w-[68ch]">{row.definition}</p><p className="max-w-[68ch]"><strong>Mã biến:</strong> <span className="break-all font-mono">{row.feature}</span></p>{row.caution ? <p className="max-w-[68ch]"><strong>Lưu ý khi diễn giải:</strong> {descriptiveCaution(row.caution)}</p> : null}{!row.available ? <p className="max-w-[68ch]">Chưa có cột này trong bảng dữ liệu đang nạp.</p> : null}</div>
        </details>)}
      </div>
      {!filtered.length ? <p className="max-w-[68ch] py-6 text-sm text-ink-muted">Không tìm thấy đặc trưng phù hợp. Thử đổi từ khóa hoặc nhóm.</p> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3 text-xs text-ink-muted"><span>{filtered.length ? `${currentPage * 12 + 1}–${Math.min((currentPage + 1) * 12, filtered.length)}` : "0"} / {filtered.length} đặc trưng</span><div className="flex gap-2"><button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="min-h-[44px] min-w-[44px] md:min-h-[30px] rounded-md border border-hairline-strong px-3 py-1.5 text-ink-secondary disabled:opacity-40 cursor-pointer">Trang trước</button><button type="button" disabled={(currentPage + 1) * 12 >= filtered.length} onClick={() => setPage(currentPage + 1)} className="min-h-[44px] min-w-[44px] md:min-h-[30px] rounded-md border border-hairline-strong px-3 py-1.5 text-ink-secondary disabled:opacity-40 cursor-pointer">Trang sau</button></div></div>
      <p className="mt-3 max-w-[68ch] text-xs leading-relaxed text-ink-muted">Hệ số trong danh mục được tính giữa cột số và hiệu số bàn chủ nhà − đội khách, dùng các trận hợp lệ riêng của từng cột. Số mẫu có thể khác nhau. Nhãn H/D/A và chuỗi W/D/L không được mã hóa thành số để tính hệ số. Bấm vào tên để xem định nghĩa và lưu ý.</p>
    </details>
  </div>;
}
