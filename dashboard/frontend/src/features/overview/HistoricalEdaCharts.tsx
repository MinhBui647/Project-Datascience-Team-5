"use client";

import { useMemo, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import type { EChartsOption, TooltipComponentOption } from "echarts";
import { ArrowUpRight, ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  SERIES_PALETTE,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { forecastApi } from "@/lib/api";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClubDetailResponse, ClubInfo } from "@/types/forecast";

type ClubChartTab = "elo" | "venue" | "seasons";

export function HistoricalEdaCharts({
  clubDetail,
  seasons,
  clubs,
  theme,
  audienceMode,
  onPredictClub,
}: {
  clubDetail?: ClubDetailResponse;
  seasons?: string[];
  clubs?: ClubInfo[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  onPredictClub: (team: string, opponent: string) => void;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [clubChartTab, setClubChartTab] = useState<ClubChartTab>("elo");
  const [compareTeams, setCompareTeams] = useState<string[]>([]);

  const effectiveCompareTeams = useMemo(() => {
    const primary = clubDetail?.club.team_name;
    return compareTeams.filter((t) => t !== primary).slice(0, 3);
  }, [compareTeams, clubDetail?.club.team_name]);

  const availableToCompare = useMemo(() => {
    const primary = clubDetail?.club.team_name;
    const pool = clubs?.map((c) => c.team_name) ?? [];
    return pool.filter(
      (name) => name !== primary && !effectiveCompareTeams.includes(name),
    );
  }, [clubs, clubDetail?.club.team_name, effectiveCompareTeams]);

  const compareQueries = useQueries({
    queries: effectiveCompareTeams.map((team) => ({
      queryKey: ["club-detail", team, clubDetail?.season ?? ""],
      queryFn: () => forecastApi.getClubDetail(team, clubDetail?.season),
      enabled: Boolean(clubDetail && team),
      staleTime: 60_000,
    })),
  });

  const handleAddCompareTeam = (team: string) => {
    if (!team || team === clubDetail?.club.team_name) return;
    setCompareTeams((prev) => {
      const cleaned = prev.filter((t) => t !== clubDetail?.club.team_name);
      if (cleaned.includes(team) || cleaned.length >= 3) return cleaned;
      return [...cleaned, team];
    });
  };

  const handleRemoveCompareTeam = (team: string) => {
    setCompareTeams((prev) => prev.filter((t) => t !== team));
  };

  const clubEloOption = useMemo<EChartsOption | null>(() => {
    if (!clubDetail) return null;

    const isComparing = effectiveCompareTeams.length > 0;

    if (!isComparing) {
      return {
        tooltip: {
          ...getLabTooltipStyle(theme),
          position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
          trigger: "axis",
        },
        grid: { top: 20, left: 20, right: 16, bottom: 16, containLabel: true },
        xAxis: {
          type: "category",
          data: clubDetail.elo_history.map((h) => h.season),
          axisLabel: {
            interval: clubDetail.elo_history.length > 14 ? 2 : 0,
            hideOverlap: true,
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            rotate: 35,
          },
        },
        yAxis: {
          type: "value",
          scale: true,
          name: isExpert ? "Điểm Elo" : "Chỉ số sức mạnh",
          nameLocation: "middle",
          nameGap: 46,
          nameTextStyle: { color: palette.textMuted, fontSize: 12 },
          axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
          splitLine: { lineStyle: { color: palette.hairline } },
        },
        series: [
          {
            name: clubDetail.club.team_name,
            type: "line",
            connectNulls: false,
            data: clubDetail.elo_history.map((h) => h.end_elo),
            smooth: true,
            symbol: "circle",
            symbolSize: 6,
            itemStyle: { color: palette.emerald },
            lineStyle: { width: 2.5, color: palette.emerald },
            areaStyle: { color: palette.emerald, opacity: 0.08 },
            markLine: {
              silent: true,
              symbol: "none",
              lineStyle: {
                type: "dashed",
                color: palette.borderStrong,
                width: 1.2,
              },
              label: {
                formatter: isExpert ? "TB giải (1500)" : "Mức trung bình giải",
                position: "insideEndTop",
                color: palette.textMuted,
                fontSize: 12,
              },
              data: [{ yAxis: 1500 }],
            },
          },
        ],
      };
    }

    const seasonSet = new Set<string>(seasons ?? []);
    for (const h of clubDetail.elo_history) seasonSet.add(h.season);
    for (const q of compareQueries) {
      if (q.data?.elo_history) {
        for (const h of q.data.elo_history) seasonSet.add(h.season);
      }
    }
    const xAxisSeasons = [...seasonSet].sort();

    const teamDetails: Array<{ team: string; detail: ClubDetailResponse; color: string }> = [
      { team: clubDetail.club.team_name, detail: clubDetail, color: palette.emerald },
    ];
    effectiveCompareTeams.forEach((team, idx) => {
      const detail = compareQueries[idx]?.data;
      if (detail) {
        teamDetails.push({ team, detail, color: SERIES_PALETTE[(idx + 1) % SERIES_PALETTE.length]! });
      }
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
        trigger: "axis",
      },
      legend: {
        top: 0,
        type: "scroll",
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 42, left: 20, right: 16, bottom: 16, containLabel: true },
      xAxis: {
        type: "category",
        data: xAxisSeasons,
        axisLabel: {
          interval: xAxisSeasons.length > 14 ? 2 : 0,
          hideOverlap: true,
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          rotate: 35,
        },
      },
      yAxis: {
        type: "value",
        scale: true,
        name: isExpert ? "Điểm Elo" : "Chỉ số sức mạnh",
        nameLocation: "middle",
        nameGap: 46,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: teamDetails.map(({ team, detail, color }, idx) => {
        const eloMap = new Map(detail.elo_history.map((h) => [h.season, h.end_elo]));
        return {
          name: team,
          type: "line" as const,
          connectNulls: false,
          data: xAxisSeasons.map((s) => eloMap.get(s) ?? null),
          smooth: false,
          symbol: "circle",
          symbolSize: idx === 0 ? 6 : 5,
          itemStyle: { color },
          lineStyle: { width: idx === 0 ? 2.8 : 2.1, color },
          ...(idx === 0
            ? {
                markLine: {
                  silent: true,
                  symbol: "none",
                  lineStyle: {
                    type: "dashed" as const,
                    color: palette.borderStrong,
                    width: 1.2,
                  },
                  label: {
                    formatter: isExpert ? "TB giải (1500)" : "Mức trung bình giải",
                    position: "insideEndTop" as const,
                    color: palette.textMuted,
                    fontSize: 12,
                  },
                  data: [{ yAxis: 1500 }],
                },
              }
            : {}),
        };
      }),
    };
  }, [clubDetail, effectiveCompareTeams, seasons, compareQueries, theme, palette, isExpert]);

  const clubVenueOption = useMemo<EChartsOption | null>(() => {
    const rows = clubDetail?.venue_by_season;
    if (!rows?.length) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 12,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 38, left: 16, right: 12, bottom: 16, containLabel: true },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.season),
        axisLabel: {
          interval: rows.length > 14 ? 2 : 0,
          hideOverlap: true,
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          rotate: 35,
        },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        axisLabel: {
          formatter: "{value}%",
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: "Sân nhà (% thắng)",
          type: "bar",
          barMaxWidth: 12,
          itemStyle: { color: palette.emerald, borderRadius: [3, 3, 0, 0] },
          data: rows.map((r) => r.home_win_pct),
        },
        {
          name: "Sân khách (% thắng)",
          type: "bar",
          barMaxWidth: 12,
          itemStyle: { color: palette.violet, borderRadius: [3, 3, 0, 0] },
          data: rows.map((r) => r.away_win_pct),
        },
      ],
    };
  }, [clubDetail, theme, palette]);

  const clubSeasonCurvesOption = useMemo<EChartsOption | null>(() => {
    const curves = clubDetail?.season_curves;
    if (!curves?.length) return null;
    const maxLen = Math.max(...curves.map((c) => c.points.length), 1);
    const rounds = Array.from({ length: maxLen }, (_, i) => i + 1);
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as TooltipComponentOption["position"],
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 12,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 38, left: 16, right: 12, bottom: 24, containLabel: true },
      xAxis: {
        type: "category",
        name: "Vòng",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        data: rounds,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
        },
      },
      yAxis: {
        type: "value",
        name: "Điểm tích lũy",
        nameTextStyle: { color: palette.textMuted, fontSize: 12, align: "left" },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: curves.map((c, idx) => ({
        name: c.season,
        type: "line",
        smooth: false,
        symbol: "circle",
        symbolSize: 4,
        lineStyle: { width: 2.2, color: SERIES_PALETTE[idx % SERIES_PALETTE.length] },
        itemStyle: { color: SERIES_PALETTE[idx % SERIES_PALETTE.length] },
        data: c.points.map((p) => p.cum_pts),
      })),
    };
  }, [clubDetail, theme, palette]);

  const visibleMatches = clubDetail
    ? showAllMatches
      ? clubDetail.match_log
      : clubDetail.match_log.slice(0, 5)
    : [];

  const isCompareLoading = compareQueries.some((q) => q.isLoading);

  return (
    <div className="space-y-5">
      {/* Selected Club Profile & Merged Multi-Club Elo Comparison */}
      {clubDetail ? (
        <div className="dash-card">
          <div className="dash-card-header">
            <div className="flex items-center gap-3 min-w-0">
              <ClubCrest
                teamName={clubDetail.club.team_name}
                shortCode={clubDetail.club.short_code}
                logoSlug={clubDetail.club.logo_slug}
                size="md"
              />
              <div className="min-w-0">
                <h3 className="dash-card-title truncate">
                  {isExpert
                    ? `Lịch sử sức mạnh Elo & Phong độ: ${clubDetail.club.team_name} (${clubDetail.season})`
                    : `Lịch sử sức mạnh & Phong độ: ${clubDetail.club.team_name} (${clubDetail.season})`}
                </h3>
                <p className="dash-card-subtitle">
                  {clubDetail.played} trận · {clubDetail.won}T – {clubDetail.drawn}H –{" "}
                  {clubDetail.lost}B · {clubDetail.pts}đ ({clubDetail.ppg.toFixed(2)} PPG)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {clubDetail.latest_elo ? (
                <Badge tone="positive">
                  {isExpert ? "Elo" : "Sức mạnh"} {clubDetail.latest_elo.toFixed(0)}
                </Badge>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  const recentOpp =
                    clubDetail.match_log[0]?.opponent ??
                    (clubDetail.club.team_name === "Arsenal"
                      ? "Manchester City"
                      : "Arsenal");
                  onPredictClub(clubDetail.club.team_name, recentOpp);
                }}
                className="inline-flex min-h-[44px] md:min-h-[28px] items-center gap-1 rounded-lg border border-positive-border bg-positive-bg px-3 py-1 text-xs font-semibold text-positive-ink hover:opacity-90 cursor-pointer"
              >
                Dự đoán <ArrowUpRight size={12} />
              </button>
            </div>

            {clubChartTab === "elo" && clubs && clubs.length > 0 ? (
              <div className="w-full pt-2 mt-1 border-t border-hairline/70 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium text-ink-muted shrink-0">
                  So sánh thêm (tối đa 3 CLB):
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-lg border border-positive-border bg-positive-bg/45 px-2.5 py-1 text-xs font-semibold text-positive-ink">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: palette.emerald }}
                  />
                  <ClubCrest teamName={clubDetail.club.team_name} size="xs" />
                  <span>{clubDetail.club.team_name}</span>
                </span>

                {effectiveCompareTeams.map((team, idx) => (
                  <span
                    key={team}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-ink"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          SERIES_PALETTE[(idx + 1) % SERIES_PALETTE.length],
                      }}
                    />
                    <ClubCrest teamName={team} size="xs" />
                    <span>{team}</span>
                    <button
                      type="button"
                      aria-label={`Bỏ so sánh ${team}`}
                      onClick={() => handleRemoveCompareTeam(team)}
                      className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[24px] md:min-w-[24px] -my-2 -mr-1.5 items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))}

                {effectiveCompareTeams.length < 3 && availableToCompare.length > 0 ? (
                  <label className="inline-flex min-h-[44px] md:min-h-[30px] items-center gap-1 rounded-lg border border-dashed border-border-strong bg-surface px-2.5 py-1 text-xs text-ink-secondary">
                    <Plus size={12} className="text-ink-muted shrink-0" />
                    <select
                      aria-label="So sánh thêm CLB (tối đa 3 CLB)"
                      value=""
                      onChange={(e) => handleAddCompareTeam(e.target.value)}
                      className="min-h-[44px] md:min-h-[26px] bg-transparent text-xs text-ink focus:outline-none cursor-pointer"
                    >
                      <option value="">
                        Thêm CLB ({effectiveCompareTeams.length}/3)
                      </option>
                      {availableToCompare.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {isCompareLoading ? (
                  <span className="text-xs text-ink-muted" role="status">
                    Đang tải dữ liệu so sánh…
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="dash-card-body space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl<ClubChartTab>
                ariaLabel="Chế độ biểu đồ hồ sơ CLB"
                value={clubChartTab}
                onChange={setClubChartTab}
                options={[
                  { value: "elo", label: isExpert ? "Lịch sử Elo" : "Lịch sử sức mạnh" },
                  { value: "venue", label: "Sân nhà / Khách" },
                  { value: "seasons", label: "So sánh các mùa" },
                ]}
              />
              {clubChartTab === "elo" && effectiveCompareTeams.length > 0 ? (
                <span className="text-xs text-ink-muted">
                  Khoảng trống trên đường biểu diễn là mùa CLB không thi đấu tại Ngoại Hạng Anh.
                </span>
              ) : null}
            </div>

            {clubChartTab === "elo" ? (
              <EChartBase
                option={clubEloOption}
                height={effectiveCompareTeams.length > 0 ? 250 : 210}
                ariaLabel={
                  effectiveCompareTeams.length > 0
                    ? `So sánh lịch sử sức mạnh giữa ${clubDetail.club.team_name} và ${effectiveCompareTeams.join(", ")}`
                    : `Lịch sử sức mạnh của ${clubDetail.club.team_name}`
                }
              />
            ) : null}

            {clubChartTab === "venue" ? (
              <div className="space-y-3">
                <EChartBase
                  option={clubVenueOption}
                  height={210}
                  ariaLabel={`Tỷ lệ thắng sân nhà vs sân khách của ${clubDetail.club.team_name}`}
                />
                {clubDetail.venue_summary && clubDetail.venue_summary.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-hairline">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-hairline bg-subtle/60 text-ink-muted uppercase tracking-wider text-xs">
                          <th className="py-1.5 px-2.5 text-left">Địa điểm</th>
                          <th className="py-1.5 px-2 text-right">Trận</th>
                          <th className="py-1.5 px-2 text-right">Thắng</th>
                          <th className="py-1.5 px-2 text-right">Hòa</th>
                          <th className="py-1.5 px-2 text-right">Thua</th>
                          <th className="py-1.5 px-2 text-right">BT TB</th>
                          <th className="py-1.5 px-2.5 text-right">BB TB</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clubDetail.venue_summary.map((row) => (
                          <tr key={row.venue} className="border-b border-hairline/60 last:border-0">
                            <td className="py-1.5 px-2.5 font-semibold text-ink">{row.venue}</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-ink-secondary">{row.played}</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold text-positive-ink">{row.win_pct.toFixed(1)}%</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-warning-ink">{row.draw_pct.toFixed(1)}%</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-ink-secondary">{row.loss_pct.toFixed(1)}%</td>
                            <td className="py-1.5 px-2 text-right font-mono tabular-nums text-ink">{row.avg_gf.toFixed(2)}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-ink-secondary">{row.avg_ga.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : null}

            {clubChartTab === "seasons" ? (
              <EChartBase
                option={clubSeasonCurvesOption}
                height={210}
                ariaLabel={`So sánh điểm tích lũy các mùa gần nhất của ${clubDetail.club.team_name}`}
              />
            ) : null}

            {/* Responsive Match Log */}
            <div className="space-y-2 border-t border-hairline pt-3">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-muted">
                <span>Nhật ký trận đấu gần đây</span>
                <span>{clubDetail.match_log.length} trận</span>
              </div>

              <div className="space-y-1.5">
                {visibleMatches.map((m) => (
                  <div
                    key={m.match_id}
                    className="rounded-lg border border-hairline bg-subtle/60 px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2 flex-1 min-w-0">
                      <span className="hidden sm:inline font-mono text-ink-muted w-22 shrink-0">
                        {m.date}
                      </span>
                      <span className="hidden sm:inline font-mono text-xs px-1.5 py-0.5 rounded bg-surface border border-hairline text-ink-secondary shrink-0">
                        {m.venue === "H" ? "Sân nhà" : "Sân khách"}
                      </span>
                      <span className="inline-flex items-center gap-2 font-semibold text-ink min-w-0 flex-1">
                        <ClubCrest teamName={m.opponent} size="xs" />
                        <span className="truncate">vs {m.opponent}</span>
                      </span>
                      <span className="sm:hidden inline-flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold text-ink">
                          {m.goals_for}–{m.goals_against}
                        </span>
                        <Badge
                          size="sm"
                          tone={
                            m.result === "W"
                              ? "positive"
                              : m.result === "D"
                                ? "warning"
                                : "negative"
                          }
                        >
                          {m.result === "W" ? "Thắng" : m.result === "D" ? "Hòa" : "Thua"}
                        </Badge>
                      </span>
                    </div>

                    <div className="flex sm:hidden items-center justify-between text-xs text-ink-muted font-mono">
                      <span>{m.date}</span>
                      <span>{m.venue === "H" ? "Sân nhà" : "Sân khách"}</span>
                    </div>

                    <div className="hidden sm:flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-ink">
                        {m.goals_for}–{m.goals_against}
                      </span>
                      <Badge
                        size="sm"
                        tone={
                          m.result === "W"
                            ? "positive"
                            : m.result === "D"
                              ? "warning"
                              : "negative"
                        }
                      >
                        {m.result === "W" ? "Thắng" : m.result === "D" ? "Hòa" : "Thua"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>

              {clubDetail.match_log.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllMatches((v) => !v)}
                  className="w-full min-h-[44px] md:min-h-[32px] inline-flex items-center justify-center gap-1 rounded-lg border border-hairline bg-subtle py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                >
                  {showAllMatches ? (
                    <>
                      <ChevronUp size={13} /> Thu gọn
                    </>
                  ) : (
                    <>
                      <ChevronDown size={13} /> Xem tất cả {clubDetail.match_log.length} trận
                    </>
                  )}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
