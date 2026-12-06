"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  SERIES_PALETTE,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClubTrajectory, StandingsRow } from "@/types/forecast";

type RaceMetric = "cum_pts" | "elo" | "cum_gd";
type Cohort = "top6" | "relegation";
type Timeframe = "5V" | "10V" | "20V" | "all";

interface SeasonRaceChartProps {
  season: string;
  standings: StandingsRow[];
  trajectories: ClubTrajectory[];
  selectedClub: string;
  onSelectClub: (team: string) => void;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}

function getReadableSeriesTextColor(
  seriesColor: string,
  theme: "dark" | "light",
  palette: ReturnType<typeof getLabPalette>,
): string {
  if (theme === "light") {
    if (seriesColor === "#10B981") return palette.emeraldText;
    if (seriesColor === "#8B5CF6") return palette.violetText;
    if (seriesColor === "#F59E0B") return "#B45309";
    if (seriesColor === "#38BDF8") return "#0369A1";
    if (seriesColor === "#F43F5E") return "#BE123C";
    return palette.textSecondary;
  }
  if (seriesColor === "#8B5CF6") return palette.violetText;
  if (seriesColor === "#10B981") return palette.emeraldText;
  return seriesColor;
}

export function SeasonRaceChart({
  season,
  standings,
  trajectories,
  selectedClub,
  onSelectClub,
  theme,
  audienceMode,
}: SeasonRaceChartProps) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [metric, setMetric] = useState<RaceMetric>("cum_pts");
  const [cohort, setCohort] = useState<Cohort>("top6");
  const [timeframe, setTimeframe] = useState<Timeframe>("all");
  const [hoverRound, setHoverRound] = useState<number | null>(null);

  const standingsMap = useMemo(
    () => new Map(standings.map((s) => [s.team_name, s])),
    [standings],
  );

  const plottedClubs = useMemo(() => {
    const base =
      cohort === "top6"
        ? trajectories.slice(0, 6)
        : trajectories.slice(-6);
    const hasSelected = base.some((c) => c.team_name === selectedClub);
    if (!hasSelected) {
      const found = trajectories.find((c) => c.team_name === selectedClub);
      if (found) return [found, ...base.slice(0, 5)];
    }
    return base;
  }, [trajectories, cohort, selectedClub]);

  const maxRound = useMemo(
    () => Math.max(...plottedClubs.map((c) => c.points.length), 1),
    [plottedClubs],
  );

  const timeframeOptions = useMemo(() => {
    const opts: Array<{ value: Timeframe; label: string }> = [
      { value: "5V", label: "5V" },
    ];
    if (maxRound >= 10) opts.push({ value: "10V", label: "10V" });
    if (maxRound >= 20) opts.push({ value: "20V", label: "20V" });
    opts.push({ value: "all", label: "Cả mùa" });
    return opts;
  }, [maxRound]);

  const effectiveTimeframe: Timeframe = timeframeOptions.some(
    (o) => o.value === timeframe,
  )
    ? timeframe
    : "all";

  const handleCohortChange = (nextCohort: Cohort) => {
    setCohort(nextCohort);
    const nextClub =
      nextCohort === "top6"
        ? trajectories[0]?.team_name
        : trajectories[Math.max(0, trajectories.length - 6)]?.team_name;
    if (nextClub) {
      onSelectClub(nextClub);
    }
  };

  const windowStart = useMemo(() => {
    if (effectiveTimeframe === "all") return 1;
    const w =
      effectiveTimeframe === "5V" ? 5 : effectiveTimeframe === "10V" ? 10 : 20;
    return Math.max(1, maxRound - w + 1);
  }, [effectiveTimeframe, maxRound]);

  const rounds = useMemo(() => {
    const out: number[] = [];
    for (let r = windowStart; r <= maxRound; r++) out.push(r);
    return out;
  }, [windowStart, maxRound]);

  const activeRound =
    hoverRound !== null && hoverRound >= windowStart && hoverRound <= maxRound
      ? hoverRound
      : maxRound;

  const focusedClub = useMemo(
    () =>
      plottedClubs.find((c) => c.team_name === selectedClub) ?? plottedClubs[0],
    [plottedClubs, selectedClub],
  );

  const focusedPoint = useMemo(() => {
    if (!focusedClub) return null;
    return (
      focusedClub.points.find((p) => p.match_number === activeRound) ??
      focusedClub.points[focusedClub.points.length - 1] ??
      null
    );
  }, [focusedClub, activeRound]);

  const option = useMemo<EChartsOption>(() => {
    const xCats = rounds.map((r) => `V${r}`);
    const series = plottedClubs.map((club, idx) => {
      const color = SERIES_PALETTE[idx % SERIES_PALETTE.length]!;
      const isFocused = club.team_name === (focusedClub?.team_name ?? "");
      const byRound = new Map(club.points.map((p) => [p.match_number, p]));
      const vals = rounds.map((r) => {
        const pt = byRound.get(r);
        if (!pt) return null;
        if (metric === "cum_pts") return pt.cum_pts;
        if (metric === "cum_gd") return pt.cum_gd;
        return pt.elo;
      });
      return {
        name: club.team_name,
        type: "line" as const,
        data: vals,
        showSymbol: false,
        smooth: false,
        z: isFocused ? 10 : 2,
        lineStyle: {
          width: isFocused ? 3.2 : 1.5,
          opacity: isFocused ? 1 : 0.42,
          color,
        },
        itemStyle: { color },
        emphasis: { focus: "series" as const },
        endLabel: {
          show: isFocused,
          formatter: () => club.short_code,
          color: getReadableSeriesTextColor(color, theme, palette),
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          fontWeight: 700,
        },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      grid: { top: 18, left: 16, right: 52, bottom: 16, containLabel: true },
      xAxis: {
        type: "category",
        data: xCats,
        boundaryGap: false,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
        },
      },
      yAxis: {
        type: "value",
        scale: metric === "elo",
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series,
    };
  }, [rounds, plottedClubs, focusedClub, metric, theme, palette]);

  const focusedVal = focusedPoint
    ? metric === "cum_pts"
      ? `${focusedPoint.cum_pts} đ`
      : metric === "cum_gd"
        ? `${focusedPoint.cum_gd >= 0 ? "+" : ""}${focusedPoint.cum_gd}`
        : focusedPoint.elo !== null
          ? `${focusedPoint.elo.toFixed(0)}`
          : "—"
    : "—";

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Đường đua mùa giải {season}</h3>
          <p className="dash-card-subtitle">
            Rê chuột trên biểu đồ để so từng vòng đấu hoặc chọn CLB ở bảng bên phải
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            ariaLabel="Chỉ số đường đua"
            value={metric}
            onChange={setMetric}
            options={[
              { value: "cum_pts", label: "Điểm tích lũy" },
              { value: "elo", label: isExpert ? "Điểm Elo" : "Sức mạnh" },
              { value: "cum_gd", label: "Hiệu số" },
            ]}
          />

          <SegmentedControl
            ariaLabel="Nhóm CLB"
            value={cohort}
            onChange={handleCohortChange}
            options={[
              { value: "top6", label: "Top 6" },
              { value: "relegation", label: "Trụ hạng" },
            ]}
          />

          <SegmentedControl
            ariaLabel="Khung vòng"
            value={effectiveTimeframe}
            onChange={setTimeframe}
            options={timeframeOptions}
          />
        </div>
      </div>

      <div className="market-body">
        <div className="p-5 min-w-0">
          {focusedClub ? (
            <div className="flex flex-wrap items-end justify-between gap-4 pb-3 mb-3 border-b border-hairline">
              <div>
                <div className="flex items-center gap-2 text-xs text-ink-secondary font-medium">
                  <ClubCrest
                    teamName={focusedClub.team_name}
                    shortCode={focusedClub.short_code}
                    logoSlug={standingsMap.get(focusedClub.team_name)?.logo_slug}
                    size="xs"
                  />
                  <span>{focusedClub.team_name}</span>
                  <span className="text-ink-muted">
                    · Hạng #{focusedPoint?.round_rank ?? focusedClub.final_rank}
                  </span>
                </div>
                <div className="font-mono text-3xl font-bold text-ink mt-1 tabular-nums">
                  {focusedVal}
                </div>
              </div>
              <div className="text-right text-xs text-ink-muted font-mono">
                <div>
                  Vòng {activeRound} / {maxRound}
                </div>
                <div>{focusedPoint?.date ?? ""}</div>
              </div>
            </div>
          ) : null}

          <EChartBase
            option={option}
            height={320}
            ariaLabel={`Biểu đồ đường đua mùa ${season}`}
            onEvents={{
              updateAxisPointer: (params: unknown) => {
                const p = params as { axesInfo?: Array<{ value?: number }> };
                const idx = p.axesInfo?.[0]?.value;
                if (typeof idx === "number" && rounds[idx] !== undefined) {
                  setHoverRound(rounds[idx]!);
                }
              },
              globalout: () => setHoverRound(null),
            }}
          />
        </div>

        <div className="market-roster">
          <div className="flex items-center justify-between px-2 pb-2.5 mb-2 border-b border-hairline text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <span>CLB đang vẽ</span>
            <span>V{activeRound}</span>
          </div>
          <div className="space-y-1">
            {plottedClubs.map((club, idx) => {
              const color = SERIES_PALETTE[idx % SERIES_PALETTE.length]!;
              const isSelected = club.team_name === (focusedClub?.team_name ?? "");
              const pt =
                club.points.find((p) => p.match_number === activeRound) ??
                club.points[club.points.length - 1];
              const valStr = pt
                ? metric === "cum_pts"
                  ? `${pt.cum_pts}`
                  : metric === "cum_gd"
                    ? `${pt.cum_gd >= 0 ? "+" : ""}${pt.cum_gd}`
                    : pt.elo !== null
                      ? `${pt.elo.toFixed(0)}`
                      : "—"
                : "—";

              return (
                <button
                  key={club.team_name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectClub(club.team_name)}
                  className={`w-full min-h-[44px] md:min-h-[36px] flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer transition-colors ${
                    isSelected
                      ? "bg-subtle ring-1 ring-hairline-strong"
                      : "hover:bg-subtle/70"
                  }`}
                >
                  <span
                    className="w-1 h-5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <ClubCrest
                    teamName={club.team_name}
                    shortCode={club.short_code}
                    logoSlug={standingsMap.get(club.team_name)?.logo_slug}
                    size="xs"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      {club.team_name}
                    </div>
                    <div className="text-xs text-ink-muted">
                      #{pt?.round_rank ?? club.final_rank}
                    </div>
                  </div>
                  <strong className="font-mono text-sm font-bold text-ink tabular-nums">
                    {valStr}
                  </strong>
                </button>
              );
            })}
          </div>
          <div className="mt-3 pt-2.5 border-t border-hairline px-2 text-xs text-ink-muted">
            Bấm vào CLB để xem hồ sơ chi tiết hoặc chọn tab &ldquo;Thực lực &amp; Phong cách CLB&rdquo;.
          </div>
        </div>
      </div>
    </div>
  );
}
