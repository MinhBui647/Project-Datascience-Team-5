"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  SERIES_PALETTE,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClubDetailResponse, EdaResponse } from "@/types/forecast";

type ClubChartTab = "elo" | "venue" | "seasons";

export function HistoricalEdaCharts({
  eda,
  clubDetail,
  theme,
  audienceMode,
  onPredictClub,
}: {
  eda?: EdaResponse;
  clubDetail?: ClubDetailResponse;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  onPredictClub: (team: string, opponent: string) => void;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [showAllMatches, setShowAllMatches] = useState(false);
  const [clubChartTab, setClubChartTab] = useState<ClubChartTab>("elo");

  const edaOption = useMemo<EChartsOption | null>(() => {
    if (!eda) return null;
    const seasons = eda.seasons.map((s) => s.season);
    const covidIdx = seasons.indexOf("2020/21");
    const covidVal = covidIdx >= 0 ? eda.seasons[covidIdx]?.home_adv_pct : undefined;

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 12,
        textStyle: { color: palette.textSecondary, fontSize: 11 },
      },
      grid: { top: 56, left: 46, right: 16, bottom: 44 },
      xAxis: {
        type: "category",
        data: seasons,
        axisLabel: {
          interval: 2,
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
          rotate: 35,
        },
      },
      yAxis: {
        type: "value",
        axisLabel: {
          formatter: "{value}%",
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 11,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: "Chủ nhà thắng (%)",
          type: "line",
          data: eda.seasons.map((s) => s.home_win_pct),
          symbol: "circle",
          symbolSize: 5,
          itemStyle: { color: palette.emerald },
          lineStyle: { width: 2.2, color: palette.emerald },
        },
        {
          name: "Khách thắng (%)",
          type: "line",
          data: eda.seasons.map((s) => s.away_win_pct),
          symbol: "circle",
          symbolSize: 5,
          itemStyle: { color: palette.violet },
          lineStyle: { width: 2.2, color: palette.violet },
        },
        {
          name: "Lợi thế sân nhà (H% - A%)",
          type: "bar",
          // Explicit series color fixes ECharts legend swatch mismatch!
          itemStyle: { color: palette.emerald, opacity: 0.45 },
          data: eda.seasons.map((s) => ({
            value: s.home_adv_pct,
            itemStyle: {
              color: s.home_adv_pct < 0 ? palette.rose : palette.emerald,
              opacity: s.home_adv_pct < 0 ? 0.85 : 0.35,
            },
          })),
          barMaxWidth: 14,
          ...(covidIdx >= 0 && covidVal !== undefined
            ? {
                markPoint: {
                  symbolSize: 36,
                  label: {
                    fontSize: 9.5,
                    color: "#FFFFFF",
                    formatter: `COVID\n${covidVal > 0 ? "+" : ""}${covidVal.toFixed(1)}%`,
                  },
                  itemStyle: { color: palette.rose },
                  data: [{ name: "COVID 2020/21", coord: [covidIdx, covidVal] }],
                },
              }
            : {}),
        },
      ],
    };
  }, [eda, theme, palette]);

  const clubEloOption = useMemo<EChartsOption | null>(() => {
    if (!clubDetail) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      grid: { top: 20, left: 56, right: 16, bottom: 36 },
      xAxis: {
        type: "category",
        data: clubDetail.elo_history.map((h) => h.season),
        axisLabel: {
          interval: clubDetail.elo_history.length > 14 ? 2 : 0,
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
          rotate: 35,
        },
      },
      yAxis: {
        type: "value",
        scale: true,
        name: isExpert ? "Điểm Elo" : "Sức mạnh (Elo)",
        nameLocation: "middle",
        nameGap: 42,
        nameTextStyle: { color: palette.textMuted, fontSize: 10.5 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 11 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: isExpert ? "Elo cuối mùa" : "Chỉ số sức mạnh",
          type: "line",
          connectNulls: false,
          data: clubDetail.elo_history.map((h) => h.end_elo),
          smooth: true,
          symbol: "circle",
          symbolSize: 6,
          itemStyle: { color: palette.emerald },
          lineStyle: { width: 2.5, color: palette.emerald },
          areaStyle: { color: "rgba(16, 185, 129, 0.12)" },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: {
              type: "dashed",
              color: palette.borderStrong,
              width: 1.2,
            },
            label: {
              formatter: "TB giải (1500)",
              position: "insideEndTop",
              color: palette.textMuted,
              fontSize: 10,
            },
            data: [{ yAxis: 1500 }],
          },
        },
      ],
    };
  }, [clubDetail, theme, palette, isExpert]);

  const clubVenueOption = useMemo<EChartsOption | null>(() => {
    const rows = clubDetail?.venue_by_season;
    if (!rows?.length) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 12,
        textStyle: { color: palette.textSecondary, fontSize: 11 },
      },
      grid: { top: 38, left: 44, right: 12, bottom: 36 },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.season),
        axisLabel: {
          interval: rows.length > 14 ? 2 : 0,
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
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
          fontSize: 10,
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
        trigger: "axis",
      },
      legend: {
        top: 0,
        itemGap: 12,
        textStyle: { color: palette.textSecondary, fontSize: 11 },
      },
      grid: { top: 38, left: 44, right: 12, bottom: 28 },
      xAxis: {
        type: "category",
        name: "Vòng",
        nameLocation: "middle",
        nameGap: 18,
        nameTextStyle: { color: palette.textMuted, fontSize: 10 },
        data: rounds,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
        },
      },
      yAxis: {
        type: "value",
        name: "Điểm tích lũy",
        nameTextStyle: { color: palette.textMuted, fontSize: 10 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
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

  const edaSeasons = eda?.seasons ?? [];
  const firstEdaSeason = edaSeasons[0]?.season ?? "";
  const lastEdaSeasonRow = edaSeasons[edaSeasons.length - 1];
  const edaTitleRange =
    firstEdaSeason && lastEdaSeasonRow
      ? ` (${firstEdaSeason} – ${lastEdaSeasonRow.season})`
      : "";
  const edaFooterNote = lastEdaSeasonRow
    ? lastEdaSeasonRow.n_matches < 380
      ? `* Mùa ${lastEdaSeasonRow.season} mới đá ${lastEdaSeasonRow.n_matches} trận (đang diễn ra)`
      : `* Mùa ${lastEdaSeasonRow.season} đã hoàn tất (${lastEdaSeasonRow.n_matches} trận)`
    : "";
  const clubSeasonsCount =
    clubDetail?.venue_by_season?.length ??
    clubDetail?.elo_history.length ??
    eda?.total_seasons;
  const clubSeasonsLabel = clubSeasonsCount ? `${clubSeasonsCount} mùa` : "các mùa";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {/* Multi-Season EDA */}
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <h3 className="dash-card-title">
              Xu hướng {eda?.total_seasons ? `${eda.total_seasons} mùa giải` : "nhiều mùa giải"}
              {edaTitleRange}
            </h3>
            <p className="dash-card-subtitle">
              Điểm nhấn: Mùa COVID 2020/21 không khán giả khiến lợi thế sân nhà tụt xuống -2.4%
            </p>
          </div>
          {eda ? (
            <Badge tone="neutral">
              {eda.total_matches.toLocaleString()} trận · TB {eda.overall_avg_goals} bàn/trận
            </Badge>
          ) : null}
        </div>
        <div className="dash-card-body">
          <EChartBase
            option={edaOption}
            height={310}
            ariaLabel={`Xu hướng ${eda?.total_seasons ?? "nhiều"} mùa giải EPL`}
          />
        </div>
        <div className="dash-card-footer">
          <span>{edaFooterNote}</span>
          {eda ? (
            <span className="font-mono">
              H {eda.overall_home_pct}% · D {eda.overall_draw_pct}% · A {eda.overall_away_pct}%
            </span>
          ) : null}
        </div>
      </div>

      {/* Selected Club Profile */}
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
                  Hồ sơ CLB: {clubDetail.club.team_name} ({clubDetail.season})
                </h3>
                <p className="dash-card-subtitle">
                  {clubDetail.played} trận · {clubDetail.won}T – {clubDetail.drawn}H –{" "}
                  {clubDetail.lost}B · {clubDetail.pts}đ ({clubDetail.ppg.toFixed(2)} PPG)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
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
                className="inline-flex items-center gap-1 rounded-lg border border-positive-border bg-positive-bg px-2.5 py-1 text-xs font-semibold text-positive-ink hover:opacity-90 cursor-pointer"
              >
                Dự đoán <ArrowUpRight size={12} />
              </button>
            </div>
          </div>

          <div className="dash-card-body space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl<ClubChartTab>
                ariaLabel="Chế độ biểu đồ hồ sơ CLB"
                value={clubChartTab}
                onChange={setClubChartTab}
                options={[
                  { value: "elo", label: isExpert ? `Elo ${clubSeasonsLabel}` : `Sức mạnh ${clubSeasonsLabel}` },
                  { value: "venue", label: "Sân nhà / Khách" },
                  { value: "seasons", label: "So sánh các mùa" },
                ]}
              />
            </div>

            {clubChartTab === "elo" ? (
              <EChartBase
                option={clubEloOption}
                height={195}
                ariaLabel={`Lịch sử sức mạnh của ${clubDetail.club.team_name}`}
              />
            ) : null}

            {clubChartTab === "venue" ? (
              <div className="space-y-3">
                <EChartBase
                  option={clubVenueOption}
                  height={195}
                  ariaLabel={`Tỷ lệ thắng sân nhà vs sân khách của ${clubDetail.club.team_name}`}
                />
                {clubDetail.venue_summary && clubDetail.venue_summary.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-hairline">
                    <table className="w-full text-[11.5px] border-collapse">
                      <thead>
                        <tr className="border-b border-hairline bg-subtle/60 text-ink-muted uppercase tracking-wider text-[10.5px]">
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
                            <td className="py-1.5 px-2 text-right font-mono text-ink-secondary">{row.played}</td>
                            <td className="py-1.5 px-2 text-right font-mono font-semibold text-positive-ink">{row.win_pct.toFixed(1)}%</td>
                            <td className="py-1.5 px-2 text-right font-mono text-warning-ink">{row.draw_pct.toFixed(1)}%</td>
                            <td className="py-1.5 px-2 text-right font-mono text-ink-secondary">{row.loss_pct.toFixed(1)}%</td>
                            <td className="py-1.5 px-2 text-right font-mono text-ink">{row.avg_gf.toFixed(2)}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono text-ink-secondary">{row.avg_ga.toFixed(2)}</td>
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
                height={195}
                ariaLabel={`So sánh điểm tích lũy các mùa gần nhất của ${clubDetail.club.team_name}`}
              />
            ) : null}

            {/* Responsive Match Log (no cramped nested scrollbox, 2-line mobile layout) */}
            <div className="space-y-2 border-t border-hairline pt-3">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <span>Nhật ký trận đấu gần đây</span>
                <span>{clubDetail.match_log.length} trận</span>
              </div>

              <div className="space-y-1.5">
                {visibleMatches.map((m) => (
                  <div
                    key={m.match_id}
                    className="rounded-lg border border-hairline bg-subtle/60 px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                  >
                    {/* Mobile Line 1 / Desktop Main */}
                    <div className="flex items-center justify-between sm:justify-start gap-2 flex-1 min-w-0">
                      <span className="hidden sm:inline font-mono text-ink-muted w-22 shrink-0">
                        {m.date}
                      </span>
                      <span className="hidden sm:inline font-mono text-[11px] px-1.5 py-0.5 rounded bg-surface border border-hairline text-ink-secondary shrink-0">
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

                    {/* Mobile Line 2 (date + venue) */}
                    <div className="flex sm:hidden items-center justify-between text-[11px] text-ink-muted font-mono">
                      <span>{m.date}</span>
                      <span>{m.venue === "H" ? "Sân nhà" : "Sân khách"}</span>
                    </div>

                    {/* Desktop Score & Result */}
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
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-hairline bg-subtle py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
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
