"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { Plus, X } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  SERIES_PALETTE,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClubInfo } from "@/types/forecast";
import type { EdaVenue } from "@/types/eda";

type CompareMetric = "form5" | "elo" | "possession" | "xg";

export function ClubComparisonPanel({
  seasons,
  clubs,
  theme,
  audienceMode,
}: {
  seasons: string[];
  clubs: ClubInfo[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const isExpert = audienceMode === "expert";

  const ascSeasons = useMemo(() => [...seasons].sort(), [seasons]);
  const defaultFrom = ascSeasons[Math.max(0, ascSeasons.length - 6)] ?? "";
  const defaultTo = ascSeasons[ascSeasons.length - 1] ?? "";

  const [selectedTeams, setSelectedTeams] = useState<string[]>([
    "Arsenal",
    "Liverpool",
    "Manchester City",
  ]);
  const [seasonFrom, setSeasonFrom] = useState<string>(defaultFrom);
  const [seasonTo, setSeasonTo] = useState<string>(defaultTo);
  const [metric, setMetric] = useState<CompareMetric>("form5");
  const [venue, setVenue] = useState<EdaVenue>("all");
  const isEdaMetric = metric === "possession" || metric === "xg";
  const effectiveFrom = ascSeasons.includes(seasonFrom) ? seasonFrom : defaultFrom;
  const effectiveTo = ascSeasons.includes(seasonTo) ? seasonTo : defaultTo;

  const availableToAdd = useMemo(
    () =>
      clubs
        .map((c) => c.team_name)
        .filter((name) => !selectedTeams.includes(name)),
    [clubs, selectedTeams],
  );

  const compareQuery = useQuery({
    queryKey: ["clubs-compare", selectedTeams, effectiveFrom, effectiveTo],
    queryFn: () =>
      forecastApi.getClubsCompare(selectedTeams, effectiveFrom, effectiveTo),
    placeholderData: keepPreviousData,
    enabled: selectedTeams.length > 0 && Boolean(effectiveFrom && effectiveTo),
  });

  const edaQueries = useQueries({ queries: selectedTeams.map(team => ({
    queryKey: ["eda-explorer", "all", team, venue],
    queryFn: () => forecastApi.getEdaExplorer({ season: "all", team, venue }),
    staleTime: 60_000,
    enabled: isEdaMetric,
  })) });

  const edaSeries = useMemo(() => edaQueries.map((q, i) => ({ team: selectedTeams[i], rows: (q.data?.possession_by_season ?? []).filter(r => r.season >= effectiveFrom && r.season <= effectiveTo && (venue === "all" || r.venue === venue)) })), [edaQueries, selectedTeams, effectiveFrom, effectiveTo, venue]);

  const edaOption = useMemo<EChartsOption | null>(() => {
    if (!isEdaMetric) return null;
    const seasons = ascSeasons.filter(s => s >= effectiveFrom && s <= effectiveTo);
    return {
      tooltip: { ...getLabTooltipStyle(theme), trigger: "axis", formatter: (params: unknown) => {
        const points = params as { axisValue?: string; seriesName?: string; data?: { value: number | null; n: number } }[];
        if (!Array.isArray(points)) return "";
        return `<strong>${escapeHtml(points[0]?.axisValue)}</strong><br/>` + points.map(p => `${escapeHtml(p.seriesName)}: ${p.data?.value == null ? "—" : escapeHtml(p.data.value.toFixed(metric === "possession" ? 1 : 2)) + (metric === "possession" ? "%" : "")} · n=${escapeHtml(p.data?.n ?? 0)}`).join("<br/>");
      } },
      legend: { top: 0, type: "scroll", textStyle: { color: palette.textSecondary, fontSize: 12 } },
      grid: { top: 45, left: 16, right: 18, bottom: 20, containLabel: true },
      xAxis: { type: "category", data: seasons, axisLabel: { rotate: 35, hideOverlap: true, interval: Math.max(0, Math.ceil(seasons.length / 10) - 1), color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 } },
      yAxis: { type: "value", min: 0, max: metric === "possession" ? 100 : undefined, name: metric === "possession" ? "Kiểm soát bóng (%)" : isExpert ? "xG / trận ghép cặp" : "Bàn kỳ vọng / trận", nameTextStyle: { color: palette.textMuted, fontSize: 12, align: "left" }, axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 }, splitLine: { lineStyle: { color: palette.hairline } } },
      series: edaSeries.map((s, i) => ({ name: s.team, type: "line", connectNulls: false, symbolSize: 6, itemStyle: { color: SERIES_PALETTE[i % SERIES_PALETTE.length] }, lineStyle: { width: 2.4 }, data: seasons.map(season => {
        const rows = s.rows.filter(r => r.season === season && (metric === "possession" ? r.possession : r.xg) !== null);
        const n = rows.reduce((sum, r) => sum + (metric === "possession" ? r.n_valid : r.n_paired), 0);
        const sum = rows.reduce((sum, r) => sum + (metric === "possession" ? (r.possession ?? 0) * r.n_valid : (r.xg ?? 0) * r.n_paired), 0);
        return { value: n ? sum / n : null, n };
      }) })),
    };
  }, [isEdaMetric, ascSeasons, effectiveFrom, effectiveTo, metric, theme, palette, isExpert, edaSeries]);

  const chartOption = useMemo<EChartsOption | null>(() => {
    const data = compareQuery.data;
    if (!data?.teams.length) return null;
    const hasAnyPoint = data.teams.some(
      (t) => (metric === "form5" ? t.form5 : t.elo).length > 0,
    );
    if (!hasAnyPoint) return null;

    // Insert null breaks across off-seasons / relegations (> 60 days gap) so ECharts does not bridge missing years
    const GAP_MS = 60 * 86_400_000;

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 44, left: 16, right: 16, bottom: 16, containLabel: true },
      xAxis: {
        type: "time",
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
        },
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        scale: metric === "elo",
        min: metric === "form5" ? 0 : undefined,
        max: metric === "form5" ? 3.05 : undefined,
        name:
          metric === "form5"
            ? "Điểm TB 5 trận"
            : isExpert
              ? "Điểm Elo"
              : "Chỉ số sức mạnh",
        nameTextStyle: { color: palette.textMuted, fontSize: 12, align: "left" },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: data.teams.map((t, idx) => {
        const pts = metric === "form5" ? t.form5 : t.elo;
        const selectedIdx = selectedTeams.indexOf(t.team_name);
        const colorIdx = selectedIdx >= 0 ? selectedIdx : idx;
        const color = SERIES_PALETTE[colorIdx % SERIES_PALETTE.length];

        const seriesData: Array<[string | number, number | null]> = [];
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i]!;
          if (i > 0) {
            const prevMs = Date.parse(pts[i - 1]!.date);
            const currMs = Date.parse(p.date);
            if (!Number.isNaN(prevMs) && !Number.isNaN(currMs) && currMs - prevMs > GAP_MS) {
              seriesData.push([prevMs + 86_400_000, null]);
            }
          }
          seriesData.push([p.date, p.value]);
        }

        return {
          name: t.team_name,
          type: "line",
          connectNulls: false,
          symbol: "none",
          smooth: false,
          lineStyle: { width: 2.2, color },
          itemStyle: { color },
          data: seriesData,
        };
      }),
    };
  }, [compareQuery.data, metric, theme, palette, isExpert, selectedTeams]);

  const handleAddTeam = (team: string) => {
    if (!team || selectedTeams.includes(team) || selectedTeams.length >= 4) {
      return;
    }
    setSelectedTeams((prev) => [...prev, team]);
  };

  const handleRemoveTeam = (team: string) => {
    if (selectedTeams.length <= 1) return;
    setSelectedTeams((prev) => prev.filter((t) => t !== team));
  };

  return (
    <section id="eda-compare" className="dash-card scroll-mt-6">
      <div className="dash-card-header flex-wrap gap-3">
        <div>
          <h3 className="dash-card-title">
            Đặt các CLB trên cùng một thước đo
          </h3>
          <p className="dash-card-subtitle">
            Dùng chung cặp đội và khoảng mùa cho phong độ, sức mạnh, kiểm soát bóng và chất lượng cơ hội.
          </p>
        </div>

        <SegmentedControl<CompareMetric>
          ariaLabel="Chỉ số so sánh CLB"
          value={metric}
          onChange={setMetric}
          options={[
            { value: "form5", label: "Phong độ 5 trận" },
            { value: "elo", label: isExpert ? "Elo theo thời gian" : "Chỉ số sức mạnh" },
            { value: "possession", label: "Kiểm soát bóng" },
            { value: "xg", label: isExpert ? "xG theo mùa" : "Bàn kỳ vọng" },
          ]}
        />
      </div>

      <div className="dash-card-body space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Selected team chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedTeams.map((team, idx) => (
              <span
                key={team}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-ink"
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: SERIES_PALETTE[idx % SERIES_PALETTE.length],
                  }}
                />
                <ClubCrest teamName={team} size="xs" />
                <span>{team}</span>
                {selectedTeams.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Bỏ ${team}`}
                    onClick={() => handleRemoveTeam(team)}
                    className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] md:min-w-[28px] -my-2 -mr-1.5 items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </span>
            ))}

            {selectedTeams.length < 4 && availableToAdd.length > 0 ? (
              <label className="inline-flex min-h-[44px] md:min-h-[32px] items-center gap-1 rounded-lg border border-dashed border-border-strong bg-surface px-2.5 py-1 text-xs text-ink-secondary">
                <Plus size={12} className="text-ink-muted" />
                <select
                  aria-label="Thêm CLB để so sánh"
                  value=""
                  onChange={(e) => handleAddTeam(e.target.value)}
                  className="min-h-[44px] md:min-h-[28px] bg-transparent text-xs text-ink focus:outline-none cursor-pointer"
                >
                  <option value="">Thêm đội ({selectedTeams.length}/4)</option>
                  {availableToAdd.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          {/* Season range selectors */}
          {ascSeasons.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-ink-muted">Giai đoạn:</span>
              <select
                aria-label="Từ mùa"
                value={effectiveFrom}
                onChange={(e) => {
                  const next = e.target.value;
                  setSeasonFrom(next);
                  if (next > effectiveTo) setSeasonTo(next);
                }}
                className="min-h-[44px] md:min-h-[32px] rounded-lg border border-hairline bg-surface px-2.5 py-1 font-mono text-xs text-ink cursor-pointer"
              >
                {ascSeasons.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <span className="text-ink-muted">→</span>
              <select
                aria-label="Đến mùa"
                value={effectiveTo}
                onChange={(e) => {
                  const next = e.target.value;
                  setSeasonTo(next);
                  if (next < effectiveFrom) setSeasonFrom(next);
                }}
                className="min-h-[44px] md:min-h-[32px] rounded-lg border border-hairline bg-surface px-2.5 py-1 font-mono text-xs text-ink cursor-pointer"
              >
                {ascSeasons.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {isEdaMetric ? <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-muted">Trung bình theo mùa · khoảng trống là chưa có số liệu.</p><SegmentedControl<EdaVenue> ariaLabel="Sân dùng chung khi so sánh EDA" value={venue} onChange={setVenue} options={[{ value: "all", label: "Cả hai sân" }, { value: "home", label: "Sân nhà" }, { value: "away", label: "Sân khách" }]} /></div> : null}

        {isEdaMetric ? <>
          {edaQueries.some(q => q.isError) ? <ErrorBanner message="Chưa tải được toàn bộ dữ liệu để so sánh." onRetry={() => edaQueries.forEach(q => void q.refetch())} /> : edaQueries.some(q => q.isLoading) ? <LoadingSkeleton rows={2} /> : edaSeries.some(s => s.rows.some(r => (metric === "possession" ? r.possession : r.xg) !== null)) ? <EChartBase option={edaOption} height={300} ariaLabel={`So sánh ${metric === "possession" ? "kiểm soát bóng" : "bàn kỳ vọng"} giữa các CLB theo cùng khoảng mùa và sân`} /> : <EmptyState title="Chưa có số liệu trong khoảng mùa và sân này" description="Chọn giai đoạn gần đây hơn hoặc cả hai sân." />}
          <p className="text-xs text-ink-muted max-w-[68ch]">{metric === "xg" ? `${isExpert ? "xG" : "Bàn kỳ vọng"} được tính trên các trận đủ cả kiểm soát bóng và bàn kỳ vọng; số trận của từng đội hiện khi rê chuột. ` : "Mỗi trung bình được gia quyền theo số trận có dữ liệu hợp lệ. "}Các mùa chưa đủ trận vẫn được giữ trong khoảng đã chọn.</p>
        </> : compareQuery.isError ? (
          <ErrorBanner
            message={(compareQuery.error as Error).message}
            onRetry={() => compareQuery.refetch()}
          />
        ) : !chartOption && !compareQuery.isLoading ? (
          <EmptyState title="Không có dữ liệu thi đấu cho các CLB trong giai đoạn đã chọn" />
        ) : (
          <EChartBase
            option={chartOption}
            height={300}
            ariaLabel="So sánh phong độ và Elo giữa các CLB"
          />
        )}
      </div>
    </section>
  );
}
