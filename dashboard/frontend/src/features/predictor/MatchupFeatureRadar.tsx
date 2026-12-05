"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { Badge } from "@/components/ui/Badge";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { FeatureComparisonItem, H2HSummary } from "@/types/forecast";

interface MatchupFeatureRadarProps {
  homeTeam: string;
  awayTeam: string;
  homeShort: string;
  awayShort: string;
  features: FeatureComparisonItem[];
  h2h: H2HSummary;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  snapshotDate?: string | null;
  predictionMode?: string;
}

const GENERAL_LABELS: Record<string, string> = {
  elo: "Chỉ số sức mạnh tổng thể",
  position: "Thứ hạng mùa giải (nhỏ hơn = tốt hơn)",
  ppg: "Điểm trung bình / trận",
  points5: "Phong độ 5 trận gần nhất",
  xg5: "Chất lượng cơ hội (5 trận)",
  goals_for5: "Bàn thắng TB 5 trận",
  goals_against5: "Bàn thua TB 5 trận (ít hơn = tốt hơn)",
};

function computeBarWidths(item: FeatureComparisonItem): { hPct: number; aPct: number } {
  const hv = item.home_value ?? 0;
  const av = item.away_value ?? 0;

  if (!item.higher_is_better) {
    if (item.key === "position") {
      const hRank = Math.min(20, Math.max(1, hv));
      const aRank = Math.min(20, Math.max(1, av));
      return {
        hPct: Math.max(8, Math.round(((21 - hRank) / 20) * 100)),
        aPct: Math.max(8, Math.round(((21 - aRank) / 20) * 100)),
      };
    }
    const maxV = Math.max(hv, av, 0.5);
    const minV = Math.min(hv, av);
    const span = maxV + minV;
    if (span <= 1e-6) return { hPct: 50, aPct: 50 };
    return {
      hPct: Math.max(10, Math.min(100, Math.round(((span - hv) / maxV) * 85))),
      aPct: Math.max(10, Math.min(100, Math.round(((span - av) / maxV) * 85))),
    };
  }

  const maxAbs = Math.max(Math.abs(hv), Math.abs(av), 1e-6);
  return {
    hPct: Math.max(6, Math.min(100, Math.round((Math.abs(hv) / maxAbs) * 100))),
    aPct: Math.max(6, Math.min(100, Math.round((Math.abs(av) / maxAbs) * 100))),
  };
}

export function MatchupFeatureRadar({
  homeTeam,
  awayTeam,
  homeShort,
  awayShort,
  features,
  h2h,
  theme,
  audienceMode,
  snapshotDate,
  predictionMode,
}: MatchupFeatureRadarProps) {
  const isExpert = audienceMode === "expert";
  const palette = getLabPalette(theme);
  const h2hCutoffNote = snapshotDate
    ? predictionMode === "pre_match_replay"
      ? `Đối đầu trước ${snapshotDate}`
      : `Tính đến ${snapshotDate}`
    : null;

  const h2hTimeline = useMemo(() => h2h.timeline ?? [], [h2h.timeline]);
  const h2hTimelineOption = useMemo<EChartsOption | null>(() => {
    if (!h2hTimeline.length) return null;
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const pt = h2hTimeline[idx];
          if (!pt) return "";
          const gdTxt = pt.gd_home > 0 ? `+${pt.gd_home}` : `${pt.gd_home}`;
          return `<div>
            <div style="font-weight:700;margin-bottom:2px">${escapeHtml(pt.date)} (${escapeHtml(pt.season)})</div>
            <div>${escapeHtml(pt.home_team)} <b>${pt.home_goals}–${pt.away_goals}</b> ${escapeHtml(pt.away_team)}</div>
            <div style="opacity:0.8;margin-top:2px">Hiệu số (${escapeHtml(homeShort)}): <b>${gdTxt}</b></div>
          </div>`;
        },
      },
      grid: { top: 18, left: 34, right: 10, bottom: 26 },
      xAxis: {
        type: "category",
        data: h2hTimeline.map((p) => p.date.slice(0, 4)),
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
          interval: Math.max(0, Math.floor(h2hTimeline.length / 6) - 1),
        },
        axisTick: { show: false },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: `Hiệu số (${homeShort})`,
          type: "bar",
          barMaxWidth: 14,
          data: h2hTimeline.map((p) => ({
            value: p.gd_home,
            itemStyle: {
              color:
                p.gd_home > 0
                  ? palette.emerald
                  : p.gd_home < 0
                    ? palette.sky
                    : palette.amber,
              borderRadius: p.gd_home >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
            },
          })),
        },
      ],
    };
  }, [h2hTimeline, theme, palette, homeShort]);

  return (
    <div className="dash-card flex flex-col justify-between">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>So sánh sức mạnh &amp; Đối đầu gần đây</span>
            <TermHelp term="elo" />
            <TermHelp term="xg" />
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? "Các đặc trưng đầu vào thực tế cho Poisson & M3 Logistic Regression"
              : "Thanh dài hơn thể hiện ưu thế tốt hơn ở từng chỉ số trước giờ bóng lăn"}
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-5">
        {/* Home-Field Advantage Context Note */}
        <div className="rounded-lg border border-positive-border/60 bg-positive-bg/40 px-3 py-1.5 text-[11.5px] text-ink-secondary flex flex-wrap items-center justify-between gap-1.5">
          <span>
            <strong className="text-positive-ink">Lợi thế sân nhà:</strong> {homeTeam} được cộng
            tham số lợi thế sân nhà mặc định (+65 Elo trong mô hình) bên cạnh 7 chỉ số dưới đây.
          </span>
        </div>

        {/* Side-by-side Feature Bars */}
        <div className="space-y-3">
          {features.map((item) => {
            const hv = item.home_value ?? 0;
            const av = item.away_value ?? 0;
            const { hPct, aPct } = computeBarWidths(item);
            const homeBetter = item.higher_is_better ? hv > av : hv < av;
            const awayBetter = item.higher_is_better ? av > hv : av < hv;
            const displayLabel = isExpert
              ? item.label
              : (GENERAL_LABELS[item.key] ?? item.label);

            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      homeBetter ? "text-positive-ink font-semibold" : "text-ink-secondary"
                    }`}
                  >
                    {item.unit === "#" ? `#${hv}` : `${hv} ${item.unit}`.trim()}
                  </span>
                  <span className="text-ink-muted font-medium text-center truncate">
                    {displayLabel}
                  </span>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      awayBetter ? "text-info-ink font-semibold" : "text-ink-secondary"
                    }`}
                  >
                    {item.unit === "#" ? `#${av}` : `${av} ${item.unit}`.trim()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 h-1.5">
                  <div className="flex justify-end rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full bg-positive-mark transition-all duration-300"
                      style={{ width: `${hPct}%` }}
                    />
                  </div>
                  <div className="flex justify-start rounded-full bg-subtle overflow-hidden">
                    <div
                      className="h-full rounded-full bg-info-mark transition-all duration-300"
                      style={{ width: `${aPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* H2H Summary */}
        <div className="border-t border-hairline pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Đối đầu lịch sử ({h2h.total_meetings} trận EPL)
              </span>
              {h2hCutoffNote ? (
                <span className="font-mono text-[11px] text-ink-muted">
                  · {h2hCutoffNote}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
              <Badge tone="positive" size="sm">
                <span className="sm:hidden">{homeShort}</span>
                <span className="hidden sm:inline">{homeTeam}</span> thắng {h2h.home_team_wins}
              </Badge>
              <Badge tone="warning" size="sm">
                Hòa {h2h.draws}
              </Badge>
              <Badge tone="info" size="sm">
                <span className="sm:hidden">{awayShort}</span>
                <span className="hidden sm:inline">{awayTeam}</span> thắng {h2h.away_team_wins}
              </Badge>
              {h2h.points_share_home !== null && h2h.points_share_home !== undefined ? (
                <Badge tone="neutral" size="sm">
                  Điểm {homeShort}: {(h2h.points_share_home * 100).toFixed(1)}%
                </Badge>
              ) : null}
              {isExpert &&
              h2h.lopsidedness !== null &&
              h2h.lopsidedness !== undefined ? (
                <Badge tone="neutral" size="sm">
                  Độ chênh lệch đối đầu: {h2h.lopsidedness.toFixed(2)}
                </Badge>
              ) : null}
            </div>
          </div>

          {h2hTimeline.length > 0 && h2hTimelineOption ? (
            <div className="rounded-lg border border-hairline bg-subtle/40 px-2.5 pt-2 pb-1">
              <div className="text-[11px] text-ink-muted mb-1 flex items-center justify-between">
                <span>Diễn biến hiệu số đối đầu ({h2hTimeline.length} trận · góc nhìn {homeShort})</span>
              </div>
              <EChartBase
                option={h2hTimelineOption}
                height={155}
                ariaLabel={`Diễn biến hiệu số đối đầu giữa ${homeTeam} và ${awayTeam}`}
              />
            </div>
          ) : null}

          {h2h.recent_matches.length > 0 ? (
            <div className="space-y-1.5">
              {h2h.recent_matches.map((m, idx) => (
                <div
                  key={`${m.date}-${idx}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 rounded-lg border border-hairline bg-subtle/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between sm:justify-start gap-2 sm:w-24 shrink-0">
                    <span className="font-mono text-[11px] text-ink-muted">{m.date}</span>
                    <span className="sm:hidden font-mono text-[10.5px] text-ink-muted">
                      {m.season}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 flex-1 justify-center min-w-0">
                    <span className="inline-flex items-center justify-end gap-1.5 flex-1 min-w-0">
                      <span className="truncate text-right font-medium text-ink">
                        {m.home_team}
                      </span>
                      <ClubCrest teamName={m.home_team} size="xs" />
                    </span>

                    <span className="inline-flex items-center shrink-0 rounded bg-surface px-2 py-0.5 font-mono font-bold text-ink border border-hairline">
                      {m.home_goals} – {m.away_goals}
                    </span>

                    <span className="inline-flex items-center justify-start gap-1.5 flex-1 min-w-0">
                      <ClubCrest teamName={m.away_team} size="xs" />
                      <span className="truncate text-left font-medium text-ink">
                        {m.away_team}
                      </span>
                    </span>
                  </div>

                  <span className="hidden sm:inline font-mono text-[11px] text-ink-muted shrink-0 w-16 text-right">
                    {m.season}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Hai đội chưa từng gặp nhau trong dữ liệu lịch sử EPL.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
