"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { Plus, X } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  SERIES_PALETTE,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClubInfo } from "@/types/forecast";

type CompareMetric = "form5" | "elo";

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
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";

  const ascSeasons = useMemo(() => [...seasons].sort(), [seasons]);
  const defaultFrom = ascSeasons[Math.max(0, ascSeasons.length - 6)] ?? "2021/22";
  const defaultTo = ascSeasons[ascSeasons.length - 1] ?? "2026/27";

  const [selectedTeams, setSelectedTeams] = useState<string[]>([
    "Arsenal",
    "Liverpool",
    "Manchester City",
  ]);
  const [seasonFrom, setSeasonFrom] = useState<string>(defaultFrom);
  const [seasonTo, setSeasonTo] = useState<string>(defaultTo);
  const [metric, setMetric] = useState<CompareMetric>("form5");

  const availableToAdd = useMemo(
    () =>
      clubs
        .map((c) => c.team_name)
        .filter((name) => !selectedTeams.includes(name)),
    [clubs, selectedTeams],
  );

  const compareQuery = useQuery({
    queryKey: ["clubs-compare", selectedTeams, seasonFrom, seasonTo],
    queryFn: () =>
      forecastApi.getClubsCompare(selectedTeams, seasonFrom, seasonTo),
    placeholderData: keepPreviousData,
    enabled: selectedTeams.length > 0,
  });

  const chartOption = useMemo<EChartsOption | null>(() => {
    const data = compareQuery.data;
    if (!data?.teams.length) return null;

    const allDates = Array.from(
      new Set(
        data.teams.flatMap((t) =>
          (metric === "form5" ? t.form5 : t.elo).map((p) => p.date),
        ),
      ),
    ).sort();

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 11.5 },
      },
      grid: { top: 44, left: 48, right: 16, bottom: 38 },
      xAxis: {
        type: "category",
        data: allDates,
        axisLabel: {
          interval: Math.max(0, Math.floor(allDates.length / 8) - 1),
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
          formatter: (val: string) => val.slice(0, 7),
        },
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
              : "Sức mạnh (Elo)",
        nameTextStyle: { color: palette.textMuted, fontSize: 10.5 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 11,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: data.teams.map((t, idx) => {
        const pts = metric === "form5" ? t.form5 : t.elo;
        const map = new Map(pts.map((p) => [p.date, p.value]));
        const color = SERIES_PALETTE[idx % SERIES_PALETTE.length];
        return {
          name: t.team_name,
          type: "line",
          connectNulls: true,
          symbol: "none",
          smooth: metric === "form5" ? 0.15 : false,
          lineStyle: { width: 2.2, color },
          itemStyle: { color },
          data: allDates.map((d) => map.get(d) ?? null),
        };
      }),
    };
  }, [compareQuery.data, metric, theme, palette, isExpert]);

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
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            So sánh phong độ &amp; Elo nhiều CLB theo thời gian
          </h3>
          <p className="dash-card-subtitle">
            Đối chiếu tối đa 4 CLB qua khoảng mùa giải tùy chọn (trượt 5 trận gần nhất hoặc chỉ số Elo trước trận)
          </p>
        </div>

        <SegmentedControl<CompareMetric>
          ariaLabel="Chỉ số so sánh CLB"
          value={metric}
          onChange={setMetric}
          options={[
            { value: "form5", label: "Phong độ 5 trận" },
            { value: "elo", label: isExpert ? "Elo theo thời gian" : "Sức mạnh Elo" },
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
                    className="text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                ) : null}
              </span>
            ))}

            {selectedTeams.length < 4 && availableToAdd.length > 0 ? (
              <label className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border-strong bg-surface px-2 py-1 text-xs text-ink-secondary">
                <Plus size={12} className="text-ink-muted" />
                <select
                  aria-label="Thêm CLB để so sánh"
                  value=""
                  onChange={(e) => handleAddTeam(e.target.value)}
                  className="bg-transparent text-xs text-ink focus:outline-none cursor-pointer"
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
            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-muted">Giai đoạn:</span>
              <select
                aria-label="Từ mùa"
                value={seasonFrom}
                onChange={(e) => {
                  const next = e.target.value;
                  setSeasonFrom(next);
                  if (next > seasonTo) setSeasonTo(next);
                }}
                className="rounded-lg border border-hairline bg-surface px-2 py-1 font-mono text-xs text-ink"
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
                value={seasonTo}
                onChange={(e) => {
                  const next = e.target.value;
                  setSeasonTo(next);
                  if (next < seasonFrom) setSeasonFrom(next);
                }}
                className="rounded-lg border border-hairline bg-surface px-2 py-1 font-mono text-xs text-ink"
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

        {compareQuery.isError ? (
          <ErrorBanner
            message={(compareQuery.error as Error).message}
            onRetry={() => compareQuery.refetch()}
          />
        ) : (
          <EChartBase
            option={chartOption}
            height={300}
            ariaLabel="So sánh phong độ và Elo giữa các CLB"
          />
        )}
      </div>
    </div>
  );
}
