"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import { CHART_FONT_MONO, escapeHtml, getLabPalette, getLabTooltipStyle } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { EdaExplorerResponse, EdaVenue } from "@/types/eda";
import type { AudienceMode } from "@/stores/useDashboardStore";

const fmt = (value: number | null, digits = 1) => value === null ? "—" : value.toFixed(digits);

export function ClubPossessionEda({ data, venue, onVenueChange, teams, onTeamChange, theme, audienceMode }: {
  data: EdaExplorerResponse; venue: EdaVenue; onVenueChange: (venue: EdaVenue) => void;
  teams: string[]; onTeamChange: (team: string) => void;
  theme: "dark" | "light"; audienceMode: AudienceMode;
}) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const isExpert = audienceMode === "expert";
  const xgLabel = isExpert ? "xG / trận" : "Bàn kỳ vọng / trận";
  const options = useMemo(() => {
    const seasons = Array.from(new Set(data.possession_by_season.map(r => r.season))).sort();
    const bySeason: EChartsOption = {
      tooltip: { ...getLabTooltipStyle(theme), trigger: "axis", formatter: (params: unknown) => {
        const points = params as { axisValue?: string; seriesName?: string; value?: number | null }[];
        if (!Array.isArray(points)) return "";
        return `<strong>${escapeHtml(data.team)} · ${escapeHtml(points[0]?.axisValue)}</strong><br/>` + points.map(p => {
          const v = p.seriesName === "Sân nhà" ? "home" : "away";
          const row = data.possession_by_season.find(r => r.season === p.axisValue && r.venue === v);
          return `${escapeHtml(p.seriesName)}: ${p.value == null ? "—" : escapeHtml(p.value.toFixed(1)) + "%"} · n=${escapeHtml(row?.n_valid ?? 0)}/${escapeHtml(row?.n_total ?? 0)}`;
        }).join("<br/>");
      } },
      legend: { top: 0, left: 0, textStyle: { color: palette.textSecondary, fontSize: 11 } },
      grid: { top: 40, left: 42, right: 15, bottom: 50 },
      xAxis: { type: "category", data: seasons, axisLabel: { color: palette.textMuted, fontSize: 10, fontFamily: CHART_FONT_MONO, rotate: 35, interval: Math.max(0, Math.ceil(seasons.length / 8) - 1) }, axisTick: { show: false }, axisLine: { lineStyle: { color: palette.hairline } } },
      yAxis: { type: "value", min: 0, max: 100, axisLabel: { formatter: "{value}%", color: palette.textMuted, fontSize: 10, fontFamily: CHART_FONT_MONO }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: (["home", "away"] as const).filter(v => venue === "all" || v === venue).map(v => ({
        name: v === "home" ? "Sân nhà" : "Sân khách", type: "line", connectNulls: false, symbolSize: 5,
        itemStyle: { color: v === "home" ? palette.emerald : palette.violet }, lineStyle: { width: 2.4, type: v === "home" ? "solid" : "dashed" },
        data: seasons.map(s => data.possession_by_season.find(r => r.season === s && r.venue === v)?.possession ?? null),
        ...(v === "home" || venue === "away" ? { markLine: { silent: true, symbol: "none", lineStyle: { color: palette.borderStrong, type: "dotted" as const }, label: { show: false }, data: [{ yAxis: 50 }] } } : {}),
      })),
    };
    const scatter: EChartsOption = {
      tooltip: { ...getLabTooltipStyle(theme), trigger: "item", formatter: (params: unknown) => {
        const p = params as { data?: { value: (number | string)[] } };
        const v = p.data?.value;
        return v ? `<strong>${escapeHtml(v[2])}</strong> · ${escapeHtml(v[3])}<br/>Kiểm soát bóng: ${escapeHtml(Number(v[0]).toFixed(1))}%<br/>${escapeHtml(xgLabel)}: ${escapeHtml(Number(v[1]).toFixed(2))}<br/>Mẫu ghép cặp: ${escapeHtml(v[4])} đội–trận` : "";
      } },
      grid: { top: 25, left: 49, right: 18, bottom: 50 },
      xAxis: { type: "value", min: 0, max: 100, name: "Kiểm soát bóng (%)", nameLocation: "middle", nameGap: 30, nameTextStyle: { color: palette.textMuted, fontSize: 10 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10 }, splitLine: { lineStyle: { color: palette.hairline } } },
      yAxis: { type: "value", min: 0, name: xgLabel, nameTextStyle: { color: palette.textMuted, fontSize: 10 }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 10 }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: [{ name: "Đội–mùa", type: "scatter", data: data.possession_scatter.map(p => ({ name: `${p.team} ${p.season}`, value: [p.possession, p.xg, p.team, p.season, p.n], symbolSize: p.team === data.team ? 15 : 8, itemStyle: { color: p.team === data.team ? palette.emerald : palette.neutral, opacity: p.team === data.team ? 1 : 0.38 }, label: { show: p.team === data.team, formatter: p.team, position: "top", color: palette.textPrimary, fontSize: 10 } })), itemStyle: { color: palette.emerald }, emphasis: { focus: "self", scale: 1.3 } }],
    };
    return { bySeason, scatter };
  }, [data, venue, theme, palette, xgLabel]);

  return <section id="eda-club" className="dash-card scroll-mt-6" aria-labelledby="possession-eda-title">
    <div className="dash-card-header flex-wrap gap-3">
      <div className="flex items-center gap-3 min-w-0"><ClubCrest teamName={data.team} size="md" /><div><Badge tone="info">EDA · Hồ sơ CLB</Badge><h3 id="possession-eda-title" className="mt-1 text-base font-semibold text-ink">{data.team}: cầm bóng có tạo cơ hội?</h3><p className="dash-card-subtitle">{data.season === "all" ? "Toàn bộ mùa có dữ liệu" : `Mùa ${data.season}`} · Chọn CLB từ bảng xếp hạng để khám phá.</p></div></div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="CLB dùng chung cho hồ sơ EDA và bảng xếp hạng" value={data.team} onChange={e => onTeamChange(e.target.value)} className="max-w-full rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs text-ink">
          {teams.map(team => <option key={team} value={team}>{team}</option>)}
        </select>
        <SegmentedControl<EdaVenue> ariaLabel="Lọc sân cho hồ sơ kiểm soát bóng" value={venue} onChange={onVenueChange} options={[{ value: "all", label: "Cả hai sân" }, { value: "home", label: "Sân nhà" }, { value: "away", label: "Sân khách" }]} />
      </div>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-hairline px-5 py-4 gap-4 tabular-nums">
      <div><p className="text-[11px] text-ink-muted">Kiểm soát bóng TB</p><p className="mt-1 text-2xl font-mono text-positive-ink">{fmt(data.club.possession)}{data.club.possession !== null ? "%" : ""}</p><p className="text-[11px] text-ink-muted">n = {data.club.n_possession} / {data.club.n_matches} trận</p></div>
      <div><p className="text-[11px] text-ink-muted">{xgLabel}</p><p className="mt-1 text-2xl font-mono text-ink">{fmt(data.club.xg, 2)}</p><p className="text-[11px] text-ink-muted">n = {data.club.n_paired} trận ghép cặp</p></div>
      <div><p className="text-[11px] text-ink-muted">Bàn ghi / trận</p><p className="mt-1 text-2xl font-mono text-ink">{fmt(data.club.goals_for, 2)}</p><p className="text-[11px] text-ink-muted">n = {data.club.n_matches} trận</p></div>
      <div><p className="text-[11px] text-ink-muted">{isExpert ? "Spearman ρ: bóng & xG" : "Liên hệ cầm bóng & cơ hội"}</p><p className="mt-1 text-2xl font-mono text-info-ink">{fmt(data.club.possession_xg_rho, 2)}</p><p className="text-[11px] text-ink-muted">{isExpert ? "Tương quan cùng trận" : "Từ −1 đến +1 · cùng trận"}</p></div>
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 px-4 sm:px-5 py-5">
      <div className="min-w-0"><h4 className="text-sm font-semibold text-ink">03 / Dấu ấn kiểm soát bóng</h4><p className="mt-1 text-xs text-ink-muted">Theo mùa và sân · khoảng trống là thiếu số liệu.</p>{data.possession_by_season.some(r => r.possession !== null) ? <EChartBase option={options.bySeason} height={270} ariaLabel={`Kiểm soát bóng theo mùa và sân của ${data.team}`} /> : <EmptyState title="Chưa có dữ liệu kiểm soát bóng" description="Các mùa lịch sử có thể chưa được nguồn thống kê bao phủ." />}</div>
      <div className="min-w-0"><h4 className="text-sm font-semibold text-ink">04 / Từ cầm bóng đến cơ hội</h4><p className="mt-1 text-xs text-ink-muted">Mỗi điểm là một đội–mùa, lấy TB trên cùng tập trận đủ cả hai chỉ số.</p>{data.possession_scatter.length ? <EChartBase option={options.scatter} height={270} ariaLabel={`Kiểm soát bóng và ${xgLabel} theo đội mùa; nhấn mạnh ${data.team}`} /> : <EmptyState title="Chưa đủ cặp kiểm soát bóng và xG" description="Thử mùa khác hoặc đổi bộ lọc sân để có mẫu ghép cặp." />}</div>
    </div>
    <div className="dash-card-footer flex-wrap gap-2"><span>Điểm xanh: {data.team} · điểm xám: các CLB khác.</span><span>Thống kê sau trận dùng cho EDA; tương quan chưa chứng minh tác động hay giá trị dự báo.</span></div>
  </section>;
}
