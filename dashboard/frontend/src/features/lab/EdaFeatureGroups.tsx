"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CustomSeriesRenderItemAPI, CustomSeriesRenderItemParams, EChartsOption } from "echarts";
import { FlaskConical } from "lucide-react";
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
const signed = (n: number | null) => n === null ? "—" : `${n > 0 ? "+" : ""}${n.toLocaleString("vi-VN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;
const historyLabels: Record<string, string> = {
  diff_points5: "Chênh lệch điểm trung bình/trận gần đây",
  diff_goals_for5: "Chênh lệch bàn ghi trung bình/trận gần đây",
  diff_goals_against5: "Chênh lệch bàn thua trung bình/trận gần đây",
  diff_xg5: "Chênh lệch xG trung bình/trận gần đây",
  diff_xga5: "Chênh lệch xG đối phương trung bình/trận gần đây",
  diff_shots_on_target5: "Chênh lệch sút trúng đích trung bình/trận gần đây",
  diff_big_chances5: "Chênh lệch cơ hội lớn trung bình/trận gần đây",
  diff_possession5: "Chênh lệch kiểm soát bóng trung bình gần đây",
  diff_box_touches5: "Chênh lệch chạm bóng vòng cấm trung bình/trận gần đây",
  diff_xgot5: "Chênh lệch xGOT trung bình/trận gần đây",
};
const label = (row: { feature: string; label: string }) => historyLabels[row.feature] ?? row.label;

export function EdaFeatureGroups({ season: seasonProp }: { season?: string } = {}) {
  const storeSeason = useDashboardStore((s) => s.season);
  const activeSeason = seasonProp ?? storeSeason;
  const theme = useDashboardStore((s) => s.theme);
  const isExpert = useDashboardStore((s) => s.audienceMode === "expert");
  const [sample, setSample] = useState<SampleMode>("common");
  const [group, setGroup] = useState("all");
  const chartWrapRef = useRef<HTMLDivElement | null>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const check = () => {
      const w = chartWrapRef.current?.clientWidth ?? (typeof window !== "undefined" ? window.innerWidth : 1024);
      setIsNarrow(w < 560);
    };
    check();
    const el = chartWrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", check);
      return () => window.removeEventListener("resize", check);
    }
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const query = useQuery({
    queryKey: ["eda-features", activeSeason],
    queryFn: () => forecastApi.getEdaFeatures({ season: activeSeason }),
    placeholderData: keepPreviousData,
    enabled: Boolean(activeSeason),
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
      diff_points5: "Chênh điểm TB", diff_goals_for5: "Chênh bàn ghi TB", diff_goals_against5: "Chênh bàn thua TB",
      diff_ppg: "Điểm / trận", diff_xg5: "xG gần đây", diff_xga5: "xGA gần đây",
      diff_shots_on_target5: "Sút trúng đích", diff_big_chances5: "Cơ hội lớn",
      diff_possession5: "Kiểm soát bóng", diff_box_touches5: "Chạm vòng cấm", diff_xgot5: "xGOT gần đây",
      h2h_home_points: "Điểm đối đầu", h2h_home_goal_diff: "Hiệu số đối đầu",
      home_rest_days: "Cách trận EPL nhà", away_rest_days: "Cách trận EPL khách",
    };
    const value = (row: typeof shown[number]) => (sample === "common" ? row.rho_common : row.rho_goal_diff) ?? 0;
    const maximum = Math.min(1, Math.max(0.3, ...shown.map((row) => Math.abs(value(row)))) * 1.22);
    const cats = shown.map((row) => labels[row.feature] ?? row.label);
    return {
      aria: { enabled: true },
      tooltip: {
        ...getLabTooltipStyle(theme),
        formatter: (params: unknown) => {
          const row = shown[(params as { dataIndex: number }).dataIndex];
          if (!row) return "";
          return `<strong>${escapeHtml(label(row))}</strong><br/>${escapeHtml(row.group)}<br/>Liên hệ với hiệu số bàn nhà−khách: ${signed(value(row))}<br/>${sample === "common" ? `Cùng mẫu n=${number(data.common_n)}` : `Mẫu riêng n=${number(row.n_valid)}`} / ${number(data.n_matches)} trận đang chọn<br/>Độ phủ trong phạm vi đang chọn: ${row.coverage_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%${isExpert ? `<br/>${escapeHtml(row.feature)}` : ""}`;
        },
      },
      grid: { top: isNarrow ? 26 : 12, left: isNarrow ? 44 : 156, right: isNarrow ? 44 : 48, bottom: 52 },
      xAxis: {
        type: "value", min: -Number(maximum.toFixed(2)), max: Number(maximum.toFixed(2)), splitNumber: 4,
        name: isExpert ? "Spearman ρ với hiệu số bàn" : "Ngược chiều  ←  0  →  Cùng chiều", nameLocation: "middle", nameGap: 32,
        nameTextStyle: { color: palette.textSecondary, fontSize: 12 },
        axisLabel: { color: palette.textMuted, fontSize: 12, fontFamily: CHART_FONT_MONO, hideOverlap: true, formatter: (v: number) => v === 0 ? "0" : v.toFixed(2) },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category", inverse: true, data: cats,
        axisLabel: isNarrow
          ? { show: false }
          : { color: palette.textSecondary, fontSize: 12, width: 146, overflow: "break", interval: 0 },
        axisTick: { show: false }, axisLine: { show: false },
      },
      series: [
        ...(isNarrow
          ? [{
              type: "custom" as const,
              silent: true,
              tooltip: { show: false },
              renderItem: (params: CustomSeriesRenderItemParams, api: CustomSeriesRenderItemAPI) => {
                const idx = params.dataIndex;
                const coordSys = params.coordSys as { x?: number } | undefined;
                const yPt = api.coord([0, idx]);
                return {
                  type: "text" as const,
                  style: {
                    x: coordSys?.x ?? 32,
                    y: (yPt[1] ?? 0) - 14,
                    text: cats[idx] ?? "",
                    fill: palette.textSecondary,
                    fontSize: 12,
                    fontWeight: 500,
                    fontFamily: "Inter, sans-serif",
                    textAlign: "left" as const,
                    textVerticalAlign: "bottom" as const,
                  },
                };
              },
              data: cats.map((_, idx) => idx),
              z: 5,
            }]
          : []),
        {
          name: "Liên hệ với hiệu số bàn", type: "bar", barMaxWidth: isNarrow ? 13 : 17,
          itemStyle: { color: palette.emerald },
          data: shown.map((row) => {
            const v = value(row);
            return {
              value: v,
              itemStyle: { color: v >= 0 ? palette.emerald : palette.violet, borderRadius: v >= 0 ? [0, 3, 3, 0] : [3, 0, 0, 3] },
              label: {
                show: true,
                position: (v >= 0 ? "right" : "left") as "right" | "left",
                distance: 6,
                color: palette.textSecondary,
                fontFamily: CHART_FONT_MONO,
                fontSize: 12,
                formatter: signed(v),
              },
            };
          }),
          markLine: { silent: true, symbol: "none", lineStyle: { color: palette.borderStrong, type: "solid" }, label: { show: false }, data: [{ xAxis: 0 }] },
        },
      ],
    };
  }, [data, features, isExpert, isNarrow, palette, sample, theme]);

  if (query.isLoading) return <LoadingSkeleton variant="overview" />;
  if (query.isError && !data) return <ErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />;
  if (!data?.features.length) return <EmptyState title="Chưa có chỉ số trước trận để khám phá" description="Chọn một mùa khác để xem những chỉ số hiện có." />;

  const coefficient = (row: typeof features[number]) => (sample === "common" ? row.rho_common : row.rho_goal_diff) ?? 0;
  const positive = features.find((row) => coefficient(row) > 0);
  const negative = features.find((row) => coefficient(row) < 0);
  const nPositive = features.filter((row) => coefficient(row) > 0).length;
  const nNegative = features.filter((row) => coefficient(row) < 0).length;

  return (
    <section className="dash-card" aria-busy={query.isFetching}>
      <div className="dash-card-header flex-wrap gap-3">
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-info-ink"><FlaskConical size={13} /> Gợi ý từ dữ liệu</div>
          <h3 className="dash-card-title">Chỉ số liên hệ với hiệu số bàn</h3>
          <p className="dash-card-subtitle">Danh mục {number(data.catalogue?.length ?? data.features.length)} đặc trưng bóng đá · {data.catalogue_groups?.length ?? data.groups.length} nhóm · {data.season === "all" ? "Toàn bộ lịch sử" : `Mùa ${data.season}`}</p>
        </div>
        <Badge tone="info">{isExpert ? "EDA · Liên hệ đơn biến" : "Khám phá mối liên hệ"}</Badge>
      </div>

      <div className="dash-card-body space-y-4">
        <div className="flex flex-col gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl<SampleMode> ariaLabel="Mẫu tính liên hệ đặc trưng đại diện" value={sample} onChange={setSample} options={[{ value: "available", label: "Dữ liệu sẵn có" }, { value: "common", label: "Cùng tập trận" }]} />
          <label className="flex items-center gap-2 text-xs text-ink-muted"><span className="shrink-0">Nhóm đặc trưng</span><select aria-label="Lọc nhóm đặc trưng" value={effectiveGroup} onChange={(event) => setGroup(event.target.value)} className="min-h-[44px] md:min-h-8 min-w-0 max-w-full rounded-md border border-hairline-strong bg-subtle px-2.5 py-1.5 text-xs text-ink sm:max-w-64"><option value="all">Tất cả nhóm</option>{data.groups.map((g) => <option key={g.group} value={g.group}>{g.group}</option>)}</select></label>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-[1.2fr_0.8fr]">
          <div ref={chartWrapRef} className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium text-ink">Liên hệ với hiệu số bàn nhà − khách</span><span className="font-mono text-xs text-ink-muted">Top {Math.min(8, features.length)}/{features.length} · {sample === "common" ? `Mẫu chung n=${number(data.common_n)} / ${number(data.n_matches)}` : `Tối đa n=${number(data.n_matches)}`}</span></div>
            {option ? <EChartBase option={option} height={isNarrow ? 410 : 340} ariaLabel="Biểu đồ thanh so sánh chiều và độ lớn liên hệ của tối đa tám đặc trưng với hiệu số bàn thắng" /> : <EmptyState title={sample === "common" ? "Chưa đủ trận có đầy đủ các chỉ số" : "Chưa đủ dữ liệu để xem mối liên hệ"} description="Một số chỉ số chỉ được thu thập từ các mùa gần đây. Bạn có thể chuyển sang dữ liệu sẵn có của từng chỉ số hoặc chọn mùa khác." />}
            <p className="text-xs leading-relaxed text-ink-muted">Thanh xanh: cùng chiều hiệu số bàn nhà–khách; thanh tím: ngược chiều (xu hướng mẫu, không suy nhân quả).</p>
          </div>

          <div className="min-w-0 border-t border-hairline pt-4 xl:border-t-0 xl:border-l xl:pl-5 xl:pt-0">
            <h4 className="text-xs font-semibold text-ink">Mẫu dữ liệu cho thấy điều gì?</h4>
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">Trong {features.length} biến: {nPositive} cùng chiều, {nNegative} ngược chiều.</p>
            <div className="mt-4 space-y-4">
              {[positive, negative].filter((row) => row !== undefined).map((row) => <div key={row.feature} className={`border-l-2 pl-3 ${coefficient(row) > 0 ? "border-positive-mark" : "border-info-mark"}`}>
                <p className="text-xs font-medium leading-relaxed text-ink">{label(row)}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{isExpert ? "Spearman ρ" : "Hệ số liên hệ"} <span className="font-mono tabular-nums">{signed(coefficient(row))}</span> · {number(sample === "common" ? data.common_n : row.n_valid)} / {number(data.n_matches)} trận.</p>
                {isExpert ? <p className="mt-1 break-all font-mono text-xs text-ink-muted">{row.feature}</p> : null}
              </div>)}
            </div>
          </div>
        </div>

        <details className="border-t border-hairline pt-3">
          <summary className="inline-flex min-h-[44px] md:min-h-[28px] cursor-pointer items-center text-xs font-medium text-ink-secondary hover:text-ink">Xem cách chia nhóm của {data.features.length} biến đại diện</summary>
          <div className="mt-3 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
            {data.groups.map((row, index) => <button key={row.group} type="button" aria-pressed={effectiveGroup === row.group} onClick={() => setGroup(effectiveGroup === row.group ? "all" : row.group)} className="min-h-[44px] border-b border-hairline py-3 text-left hover:bg-subtle cursor-pointer">
              <div className="flex items-start justify-between gap-2"><span className="text-xs font-medium text-ink">{row.group}</span><span className="shrink-0 font-mono text-xs text-ink-muted">{row.n_features} biến · {row.coverage_pct.toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span></div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${row.coverage_pct}%`, backgroundColor: SERIES_PALETTE[index % SERIES_PALETTE.length] }} /></div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">Độ phủ trung bình nhóm · Liên hệ lớn nhất trên mẫu riêng: <span className="font-mono">{signed(row.strongest_rho)}</span></p>
            </button>)}
          </div>
        </details>
        <EdaFeatureCatalogue data={data} sample={sample} />
      </div>

      <div className="dash-card-footer block leading-relaxed">
        <details>
          <summary className="inline-flex min-h-[44px] md:min-h-[28px] cursor-pointer items-center font-medium text-ink-secondary hover:text-ink">Ghi chú phương pháp &amp; giới hạn</summary>
          <div className="mt-2 max-w-[68ch] space-y-1.5 text-xs text-ink-muted">
            <p>Các hệ số mô tả mẫu đã quan sát; chưa cho biết quan hệ nhân quả hoặc yếu tố nào có tác động riêng khi sức mạnh đối thủ, mùa giải và sân đấu cùng thay đổi.</p>
            <p>Tương quan chỉ tính cho cột số với hiệu số bàn chủ nhà − đội khách. Nhãn H/D/A và chuỗi W/D/L không được gán mã số thứ tự để tính hệ số.</p>
            <p>Các chỉ số gần đây là trung bình trên tối đa 5 trận EPL trước đó (có thể ít hơn 5 trận), không phải tổng điểm hay tổng bàn của 5 trận.</p>
            {data.notes.map((note) => <p key={note}>{note}</p>)}
          </div>
        </details>
      </div>
    </section>
  );
}
