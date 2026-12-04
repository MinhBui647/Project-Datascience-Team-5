"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { ArrowUpRight, FlaskConical } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle, SERIES_PALETTE } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EdaFeatureCatalogue } from "./EdaFeatureCatalogue";

type SampleMode = "available" | "common";
const number = (n: number) => n.toLocaleString("vi-VN");
const signed = (n: number | null) => n === null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(3)}`;

export function EdaFeatureGroups() {
  const season = useDashboardStore((s) => s.season);
  const theme = useDashboardStore((s) => s.theme);
  const isExpert = useDashboardStore((s) => s.audienceMode === "expert");
  const [sample, setSample] = useState<SampleMode>("common");
  const [group, setGroup] = useState("all");
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const query = useQuery({
    queryKey: ["eda-features", season],
    queryFn: () => forecastApi.getEdaFeatures({ season }),
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  const effectiveGroup = data?.groups.some((g) => g.group === group) ? group : "all";
  const features = useMemo(() => (data?.features ?? [])
    .filter((f) => effectiveGroup === "all" || f.group === effectiveGroup)
    .filter((f) => (sample === "common" ? f.rho_common : f.rho_goal_diff) !== null)
    .sort((a, b) => Math.abs(sample === "common" ? b.rho_common! : b.rho_goal_diff!) - Math.abs(sample === "common" ? a.rho_common! : a.rho_goal_diff!)), [data, effectiveGroup, sample]);

  const option = useMemo<EChartsOption | null>(() => {
    if (!data || !features.length) return null;
    const shown = features.slice(0, 8);
    const labels: Record<string, string> = {
      elo_diff: "Sức mạnh Elo", position_diff: "Thứ hạng",
      diff_points5: "Điểm 5 trận", diff_goals_for5: "Bàn ghi 5 trận", diff_goals_against5: "Bàn thua 5 trận",
      diff_ppg: "Điểm / trận", diff_xg5: "xG gần đây", diff_xga5: "xGA gần đây",
      diff_shots_on_target5: "Sút trúng đích", diff_big_chances5: "Cơ hội lớn",
      diff_possession5: "Kiểm soát bóng", diff_box_touches5: "Chạm vòng cấm", diff_xgot5: "xGOT gần đây",
      h2h_home_points: "Điểm đối đầu", h2h_home_goal_diff: "Hiệu số đối đầu",
      home_rest_days: "Cách trận EPL nhà", away_rest_days: "Cách trận EPL khách",
    };
    const value = (row: typeof shown[number]) => (sample === "common" ? row.rho_common : row.rho_goal_diff) ?? 0;
    const maximum = Math.min(1, Math.max(0.3, ...shown.map((row) => Math.abs(value(row)))) * 1.22);
    return {
      aria: { enabled: true },
      tooltip: {
        ...getLabTooltipStyle(theme),
        formatter: (params: unknown) => {
          const row = shown[(params as { dataIndex: number }).dataIndex];
          if (!row) return "";
          return `<strong>${escapeHtml(row.label)}</strong><br/>${escapeHtml(row.group)}<br/>Hệ số liên hệ: ${signed(value(row))}<br/>${sample === "common" ? `Cùng mẫu n=${number(data.common_n)}` : `Mẫu riêng n=${number(row.n_valid)}`}<br/>Độ phủ toàn mùa: ${row.coverage_pct.toFixed(1)}%${isExpert ? `<br/>${escapeHtml(row.feature)}` : ""}`;
        },
      },
      grid: { top: 10, left: 119, right: 38, bottom: 48 },
      xAxis: {
        type: "value", min: -Number(maximum.toFixed(2)), max: Number(maximum.toFixed(2)), splitNumber: 4,
        name: isExpert ? "Spearman ρ với hiệu số bàn" : "Ngược chiều  ←  0  →  Cùng chiều", nameLocation: "middle", nameGap: 30,
        nameTextStyle: { color: palette.textSecondary, fontSize: 10 },
        axisLabel: { color: palette.textMuted, fontSize: 10, fontFamily: CHART_FONT_MONO, hideOverlap: true, formatter: (v: number) => v === 0 ? "0" : v.toFixed(2) },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category", inverse: true, data: shown.map((row) => labels[row.feature] ?? row.label),
        axisLabel: { color: palette.textSecondary, fontSize: 11, width: 109, overflow: "break" },
        axisTick: { show: false }, axisLine: { show: false },
      },
      series: [{
        name: "Liên hệ với hiệu số bàn", type: "bar", barMaxWidth: 17,
        itemStyle: { color: palette.emerald },
        data: shown.map((row) => ({ value: value(row), itemStyle: { color: value(row) >= 0 ? palette.emerald : palette.violet, borderRadius: value(row) >= 0 ? [0, 3, 3, 0] : [3, 0, 0, 3] }, label: { show: true, position: value(row) >= 0 ? "right" : "left", color: palette.textSecondary, fontFamily: CHART_FONT_MONO, fontSize: 10, formatter: signed(value(row)) } })),
        markLine: { silent: true, symbol: "none", lineStyle: { color: palette.borderStrong, type: "solid" }, label: { show: false }, data: [{ xAxis: 0 }] },
      }],
    };
  }, [data, features, isExpert, palette, sample, theme]);

  if (query.isLoading) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !data) return <ErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  if (!data?.features.length) return <EmptyState title="Chưa có đặc trưng trước trận để khám phá" description="Chọn một mùa khác hoặc kiểm tra bảng đặc trưng của pipeline." />;

  const leading = features[0];

  return (
    <section className="dash-card" aria-busy={query.isFetching}>
      <div className="dash-card-header flex-wrap gap-3">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-info-ink"><FlaskConical size={12} /> Gợi ý từ dữ liệu</div>
          <h3 className="dash-card-title">Các yếu tố liên hệ với hiệu số bàn ra sao?</h3>
          <p className="dash-card-subtitle">Danh mục {number(data.catalogue?.length ?? data.features.length)} đặc trưng bóng đá · {data.catalogue_groups?.length ?? data.groups.length} nhóm · Mùa {data.season}</p>
        </div>
        <Badge tone="info">{isExpert ? "EDA · Không phải feature importance" : "Khám phá mối liên hệ"}</Badge>
      </div>

      <div className="dash-card-body space-y-4">
        <div className="flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl<SampleMode> ariaLabel="Mẫu tính liên hệ đặc trưng đại diện" value={sample} onChange={setSample} options={[{ value: "available", label: "Dữ liệu sẵn có" }, { value: "common", label: "Cùng tập trận" }]} />
          <label className="flex items-center gap-2 text-xs text-ink-muted"><span className="shrink-0">Nhóm đặc trưng</span><select aria-label="Lọc nhóm đặc trưng" value={effectiveGroup} onChange={(event) => setGroup(event.target.value)} className="min-w-0 max-w-full rounded-md border border-hairline-strong bg-subtle px-2 py-1.5 text-xs text-ink sm:max-w-64"><option value="all">Tất cả nhóm</option>{data.groups.map((g) => <option key={g.group} value={g.group}>{g.group}</option>)}</select></label>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1.2fr_0.8fr]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium text-ink">So sánh {data.features.length} biến đại diện với hiệu số bàn</span><span className="font-mono text-[10px] text-ink-muted">{sample === "common" ? `Mẫu chung n=${number(data.common_n)}` : `Tối đa n=${number(data.n_matches)}`}</span></div>
            {option ? <EChartBase option={option} height={330} ariaLabel="Biểu đồ thanh so sánh chiều và độ lớn liên hệ của tối đa tám đặc trưng với hiệu số bàn thắng" /> : <EmptyState title={sample === "common" ? "Chưa đủ trận có đầy đủ các chỉ số" : "Chưa đủ dữ liệu để xem mối liên hệ"} description="Một số chỉ số chỉ được thu thập từ các mùa gần đây. Bạn có thể chuyển sang dữ liệu sẵn có của từng chỉ số hoặc chọn mùa khác." />}
            <p className="text-[11px] leading-relaxed text-ink-muted">Thanh xanh: cùng chiều; thanh tím: ngược chiều với hiệu số bàn. Đây là 8 chỉ số liên hệ rõ nhất trong {data.features.length} biến đại diện đang chọn, chưa phải kết quả chọn biến cho mô hình. Danh mục đầy đủ nằm bên dưới.</p>
          </div>

          <div className="min-w-0 border-t border-hairline pt-4 xl:border-t-0 xl:border-l xl:pl-5 xl:pt-0">
            <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-semibold text-ink">Các chỉ số có liên hệ rõ nhất</h4><ArrowUpRight size={15} className="text-info-ink" /></div>
            {leading ? <div className="mt-3 border-l-2 border-info-mark pl-3"><p className="text-xs font-medium text-ink">{leading.label}</p><p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">{leading.group} · Độ phủ {leading.coverage_pct.toFixed(1)}% · {isExpert ? "Spearman ρ" : "Hệ số liên hệ"} <span className="font-mono text-info-ink">{signed(sample === "common" ? leading.rho_common : leading.rho_goal_diff)}</span></p></div> : null}
            <div className="mt-4 divide-y divide-hairline">
              {features.slice(0, 6).map((row, index) => <div key={row.feature} className="flex items-center gap-3 py-2.5">
                <span className="w-4 shrink-0 font-mono text-[10px] text-ink-muted">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1"><p className="text-[11px] leading-snug text-ink">{row.label}</p>{isExpert ? <p className="mt-0.5 break-all font-mono text-[9px] text-ink-muted">{row.feature}</p> : null}</div>
                <div className="shrink-0 text-right font-mono tabular-nums"><p className="text-xs text-info-ink">{signed(sample === "common" ? row.rho_common : row.rho_goal_diff)}</p><p className="mt-0.5 text-[9px] text-ink-muted">{row.coverage_pct.toFixed(1)}% phủ</p></div>
              </div>)}
            </div>
          </div>
        </div>

        <details className="border-t border-hairline pt-3">
          <summary className="cursor-pointer text-xs font-medium text-ink-secondary hover:text-ink">Xem cách chia nhóm của {data.features.length} biến đại diện</summary>
          <div className="mt-3 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {data.groups.map((row, index) => <button key={row.group} type="button" aria-pressed={effectiveGroup === row.group} onClick={() => setGroup(effectiveGroup === row.group ? "all" : row.group)} className="border-b border-hairline py-3 text-left hover:bg-subtle">
              <div className="flex items-start justify-between gap-2"><span className="text-xs font-medium text-ink">{row.group}</span><span className="shrink-0 font-mono text-[10px] text-ink-muted">{row.n_features} biến · {row.coverage_pct.toFixed(1)}%</span></div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${row.coverage_pct}%`, backgroundColor: SERIES_PALETTE[index % SERIES_PALETTE.length] }} /></div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-ink-muted">Độ phủ trung bình nhóm · Liên hệ lớn nhất trên mẫu riêng: <span className="font-mono">{signed(row.strongest_rho)}</span></p>
            </button>)}
          </div>
        </details>
        <EdaFeatureCatalogue data={data} sample={sample} />
      </div>

      <div className="dash-card-footer block space-y-1 leading-relaxed">
        <p className="text-ink-secondary"><strong>EDA giúp tìm ra điều đáng kiểm chứng.</strong> Hai chỉ số đi cùng nhau chưa có nghĩa chỉ số này gây ra chỉ số kia. Muốn biết một yếu tố có giúp dự đoán tốt hơn hay không, cần kiểm tra mô hình trên các trận chưa dùng để huấn luyện.</p>
        <details><summary className="cursor-pointer font-medium hover:text-ink">Cách tính và những điều cần lưu ý</summary><div className="mt-2 space-y-1.5">{data.notes.map((note) => <p key={note}>{note}</p>)}</div></details>
      </div>
    </section>
  );
}
