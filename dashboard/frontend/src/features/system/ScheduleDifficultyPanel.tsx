"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { AlertTriangle, ArrowUpRight, CalendarClock, Flame, Home, Plane } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { forecastApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { ScheduleRow, SystemClubIntelResponse } from "@/types/system";

export interface ScheduleDifficultyPanelProps {
  data?: SystemClubIntelResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
}

function getReadinessTone(verdict: string | null | undefined) {
  const v = (verdict ?? "").toLowerCase();
  if (v.includes("pass") || v.includes("ready") || v === "ok") return "positive" as const;
  if (v.includes("fail") || v.includes("block")) return "negative" as const;
  return "warning" as const;
}

function getVenueLabel(venue: "home" | "away" | "unknown"): string {
  if (venue === "home") return "Nhà";
  if (venue === "away") return "Khách";
  return "Chưa rõ";
}

export function ScheduleDifficultyPanel({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
}: ScheduleDifficultyPanelProps) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const storeClub = useDashboardStore((s) => s.selectedClub);
  const storeSetClub = useDashboardStore((s) => s.setSelectedClub);
  const setActiveTab = useDashboardStore((s) => s.setActiveTab);

  const selectedClub = propSelectedClub ?? storeClub;
  const onSelectClub = propOnSelectClub ?? storeSetClub;
  const isExpert = audienceMode === "expert";
  const palette = getLabPalette(theme);

  const query = useQuery({
    queryKey: ["system", "club-intel"],
    queryFn: forecastApi.getSystemClubIntel,
    enabled: propData === undefined,
    staleTime: 60_000,
  });

  const data = propData ?? query.data;
  const isLoading = propLoading ?? (propData === undefined && query.isLoading);
  const error = propError ?? (propData === undefined ? query.error : null);
  const handleRetry = onRetry ?? (() => void query.refetch());

  const sortedRows = useMemo<ScheduleRow[]>(() => {
    const rows = data?.schedule_rows ?? [];
    return [...rows].sort((a, b) => {
      if (a.difficulty_rank !== b.difficulty_rank) {
        return a.difficulty_rank - b.difficulty_rank;
      }
      return (b.difficulty ?? 0) - (a.difficulty ?? 0);
    });
  }, [data?.schedule_rows]);

  const activeRow = useMemo<ScheduleRow | undefined>(() => {
    return (
      sortedRows.find((r) => r.team === selectedClub) ?? sortedRows[0]
    );
  }, [sortedRows, selectedClub]);

  const option = useMemo<EChartsOption | null>(() => {
    if (sortedRows.length === 0) return null;

    const teams = sortedRows.map((r) => r.team);
    const diffs = sortedRows
      .map((r) => r.difficulty)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

    const minElo = diffs.length > 0 ? Math.floor((Math.min(...diffs) - 35) / 10) * 10 : 1350;
    const maxElo = diffs.length > 0 ? Math.ceil((Math.max(...diffs) + 35) / 10) * 10 : 1750;

    const barData = sortedRows.map((r) => {
      const val = r.difficulty ?? minElo;
      const isSel = r.team === activeRow?.team;
      const rank = r.difficulty_rank;
      const color = isSel
        ? palette.sky
        : rank <= 5
          ? palette.rose
          : rank >= 16
            ? palette.emerald
            : palette.amber;
      return {
        value: val,
        itemStyle: {
          color,
          borderRadius: [0, 4, 4, 0],
          opacity: isSel ? 1 : 0.85,
        },
      };
    });

    const dotData = sortedRows.map((r, idx) => {
      const val = r.difficulty ?? minElo;
      const isSel = r.team === activeRow?.team;
      const rank = r.difficulty_rank;
      const color = isSel
        ? palette.sky
        : rank <= 5
          ? palette.rose
          : rank >= 16
            ? palette.emerald
            : palette.amber;
      return {
        value: [val, idx],
        symbolSize: isSel ? 12 : 9,
        itemStyle: {
          color,
          borderColor: palette.surface,
          borderWidth: 2,
        },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex;
          if (typeof idx !== "number") return "";
          const row = sortedRows[idx];
          if (!row) return "";

          const eloStr = row.difficulty !== null ? row.difficulty.toFixed(0) : "—";
          const expPtsStr =
            row.expected_points !== null ? `${row.expected_points.toFixed(2)} đ` : "—";
          const ownEloHtml = isExpert
            ? `<div>Elo CLB: <strong style="font-family:${CHART_FONT_MONO}">${row.own_elo !== null ? row.own_elo.toFixed(0) : "—"}</strong> · Số trận sân nhà: <strong style="font-family:${CHART_FONT_MONO}">${row.n_home}/${row.n_matches}</strong></div>`
            : "";

          return `
            <div style="font-weight:700;margin-bottom:4px">#${row.difficulty_rank} ${escapeHtml(row.team)}</div>
            <div>Elo TB đối thủ: <strong style="font-family:${CHART_FONT_MONO}">${eloStr}</strong></div>
            <div>Điểm kỳ vọng chuỗi trận: <strong style="font-family:${CHART_FONT_MONO}">${expPtsStr}</strong></div>
            <div>Đối thủ khó nhất: <strong>${escapeHtml(row.hardest_opponent || "—")}</strong></div>
            ${ownEloHtml}
            <div style="margin-top:4px;font-size:11px;color:${palette.textSecondary}">${escapeHtml(row.verdict)}</div>
          `;
        },
      },
      grid: { top: 18, left: 142, right: 98, bottom: 38 },
      xAxis: {
        type: "value",
        min: minElo,
        max: maxElo,
        name: "Elo TB đối thủ",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 11,
          fontFamily: CHART_FONT_SANS,
        },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      yAxis: {
        type: "category",
        data: teams,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          fontFamily: CHART_FONT_SANS,
          fontSize: 11,
          formatter: (val: string) => {
            const row = sortedRows.find((r) => r.team === val);
            const prefix = row ? `#${row.difficulty_rank} ` : "";
            return val === activeRow?.team
              ? `{sel|${prefix}${val}}`
              : `{norm|${prefix}${val}}`;
          },
          rich: {
            sel: {
              color: palette.sky,
              fontWeight: 700,
              fontSize: 11.5,
              fontFamily: CHART_FONT_SANS,
            },
            norm: {
              color: palette.textSecondary,
              fontWeight: 500,
              fontSize: 11,
              fontFamily: CHART_FONT_SANS,
            },
          },
        },
      },
      series: [
        {
          name: "Elo TB đối thủ",
          type: "bar",
          barWidth: 5,
          data: barData,
          z: 1,
        },
        {
          name: "Điểm mốc",
          type: "scatter",
          data: dotData,
          z: 3,
          label: {
            show: true,
            position: "right",
            distance: 8,
            fontFamily: CHART_FONT_MONO,
            fontSize: 10.5,
            color: palette.textSecondary,
            formatter: (params: unknown) => {
              const p = params as { dataIndex?: number };
              const row = typeof p.dataIndex === "number" ? sortedRows[p.dataIndex] : undefined;
              if (!row) return "";
              const elo = row.difficulty !== null ? row.difficulty.toFixed(0) : "—";
              const pts =
                row.expected_points !== null ? `${row.expected_points.toFixed(1)}đ` : "—";
              return `${elo} · ${pts}`;
            },
          },
        },
      ],
    };
  }, [sortedRows, activeRow?.team, theme, isExpert, palette]);

  const chartEvents = useMemo(
    () => ({
      click: (params: unknown) => {
        const p = params as { dataIndex?: number };
        if (typeof p.dataIndex === "number") {
          const row = sortedRows[p.dataIndex];
          if (row) onSelectClub(row.team);
        }
      },
    }),
    [sortedRows, onSelectClub],
  );

  if (isLoading) {
    return <LoadingSkeleton variant="overview" />;
  }

  if (error) {
    return (
      <ErrorBanner
        title="Không thể tải dữ liệu độ khó lịch thi đấu"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
  }

  if (!data || !data.available || sortedRows.length === 0 || !option) {
    return (
      <div className="dash-card">
        <EmptyState
          title="Chưa có dữ liệu độ khó lịch thi đấu (Mô-đun 3)"
          description="Kiểm tra file schedule_difficulty.csv hoặc trạng thái dữ liệu tại tab Readiness."
          onReset={() => setActiveTab("readiness")}
          resetLabel="Mở tab Readiness"
        />
      </div>
    );
  }

  const incompleteCount = sortedRows.filter((r) => !r.complete_window).length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      <div className="dash-card xl:col-span-7">
        <div className="dash-card-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CalendarClock size={16} className="text-warning-mark shrink-0" />
              <h3 className="dash-card-title">Độ khó 5 trận sắp tới (20 CLB)</h3>
              {data.readiness_verdict ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("readiness")}
                  className="inline-flex items-center gap-1 cursor-pointer group"
                >
                  <Badge tone={getReadinessTone(data.readiness_verdict)} size="sm">
                    Readiness: {data.readiness_verdict}
                    <ArrowUpRight size={11} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                  </Badge>
                </button>
              ) : null}
            </div>
            <p className="dash-card-subtitle mt-0.5">
              Xếp hạng từ khó nhất (#1) đến dễ nhất (#20) theo Elo trung bình đối thủ &amp; điểm kỳ vọng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <Badge tone="negative" size="sm">Khó nhất (1–5)</Badge>
            <Badge tone="positive" size="sm">Dễ nhất (16–20)</Badge>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <EChartBase
            option={option}
            height={540}
            onEvents={chartEvents}
            ariaLabel="Biểu đồ Lollipop xếp hạng độ khó lịch thi đấu 20 câu lạc bộ"
          />
        </div>
      </div>

      <div className="xl:col-span-5 space-y-5">
        {activeRow ? (
          <div className="dash-card">
            <div className="dash-card-header">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest teamName={activeRow.team} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="dash-card-title truncate">{activeRow.team}</h4>
                    <Badge
                      tone={
                        activeRow.difficulty_rank <= 5
                          ? "negative"
                          : activeRow.difficulty_rank >= 16
                            ? "positive"
                            : "warning"
                      }
                      size="sm"
                    >
                      Độ khó #{activeRow.difficulty_rank}/20
                    </Badge>
                  </div>
                  <p className="dash-card-subtitle mt-0.5">
                    Cửa sổ {activeRow.first_date} → {activeRow.last_date} ({activeRow.n_matches} trận · {activeRow.n_home} sân nhà)
                  </p>
                </div>
              </div>

              <select
                aria-label="Chọn câu lạc bộ xem lịch thi đấu"
                value={activeRow.team}
                onChange={(e) => onSelectClub(e.target.value)}
                className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-positive-mark cursor-pointer"
              >
                {sortedRows.map((r) => (
                  <option key={r.team} value={r.team}>
                    #{r.difficulty_rank} {r.team}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-5 space-y-4">
              {!activeRow.complete_window ? (
                <div className="rounded-xl border border-warning-border bg-warning-bg/70 px-3.5 py-2.5 text-xs text-warning-ink flex items-start gap-2.5">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Cảnh báo cửa sổ lịch chưa đầy đủ</div>
                    <div className="opacity-90 mt-0.5">
                      CLB hiện chỉ có <strong>{activeRow.n_matches}</strong> trận sắp tới được ghi nhận trong cửa sổ đánh giá (chưa đủ 5 trận).
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-hairline bg-subtle/60 px-3 py-2.5">
                  <div className="text-[11px] text-ink-muted">Elo TB đối thủ</div>
                  <div className="font-mono text-base font-bold text-ink mt-0.5">
                    {activeRow.difficulty !== null ? activeRow.difficulty.toFixed(0) : "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-hairline bg-subtle/60 px-3 py-2.5">
                  <div className="text-[11px] text-ink-muted">Điểm kỳ vọng</div>
                  <div className="font-mono text-base font-bold text-positive-ink mt-0.5">
                    {activeRow.expected_points !== null
                      ? `${activeRow.expected_points.toFixed(2)} đ`
                      : "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-hairline bg-subtle/60 px-3 py-2.5">
                  <div className="text-[11px] text-ink-muted">Khó nhất</div>
                  <div className="text-xs font-semibold text-negative-ink mt-1 truncate">
                    {activeRow.hardest_opponent || "—"}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-ink-muted mb-2">
                  <span className="font-semibold uppercase tracking-wider">
                    Chuỗi đối thủ sắp tới ({activeRow.opponents.length} trận)
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-info-ink">
                      <Home size={11} /> Nhà
                    </span>
                    <span className="inline-flex items-center gap-1 text-warning-ink">
                      <Plane size={11} /> Khách
                    </span>
                  </span>
                </div>

                {activeRow.opponents.length === 0 ? (
                  <EmptyState
                    title="Không có lịch trận sắp tới"
                    description="Chưa có dữ liệu đối thủ cho CLB này trong cửa sổ hiện tại."
                  />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {activeRow.opponents.slice(0, 5).map((opp, idx) => {
                      const isHardest =
                        Boolean(activeRow.hardest_opponent) &&
                        opp.opponent.toLowerCase() === activeRow.hardest_opponent.toLowerCase();
                      const isHome = opp.venue === "home";
                      const isAway = opp.venue === "away";

                      return (
                        <button
                          key={`${opp.opponent}-${idx}`}
                          type="button"
                          onClick={() => onSelectClub(opp.opponent)}
                          title={`Bấm để xem lịch của ${opp.opponent}`}
                          className={cn(
                            "flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer",
                            isHardest
                              ? "border-negative-border bg-negative-bg/70 ring-1 ring-negative-mark/40"
                              : isHome
                                ? "border-info-border bg-info-bg/55 hover:bg-info-bg"
                                : isAway
                                  ? "border-warning-border bg-warning-bg/55 hover:bg-warning-bg"
                                  : "border-hairline bg-subtle hover:bg-elevated",
                          )}
                        >
                          <ClubCrest teamName={opp.opponent} size="xs" />
                          <div>
                            <div className="text-xs font-semibold text-ink flex items-center gap-1">
                              <span>{opp.opponent}</span>
                              {isHardest ? (
                                <Flame
                                  size={12}
                                  className="text-negative-mark shrink-0"
                                  aria-label="Đối thủ khó nhất"
                                />
                              ) : null}
                            </div>
                            <div className="flex items-center gap-1.5 text-[10.5px] mt-0.5">
                              <span
                                className={cn(
                                  "font-medium",
                                  isHome
                                    ? "text-info-ink"
                                    : isAway
                                      ? "text-warning-ink"
                                      : "text-ink-muted",
                                )}
                              >
                                Sân {getVenueLabel(opp.venue).toLowerCase()}
                              </span>
                              {isHardest ? (
                                <span className="rounded bg-negative-mark/15 px-1 py-0.2 text-[9.5px] font-bold text-negative-ink">
                                  Khó nhất
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-hairline bg-subtle/50 px-3.5 py-2.5 text-xs text-ink-secondary">
                <span className="font-semibold text-ink">Nhận định: </span>
                {activeRow.verdict || "Chưa có nhận định chi tiết cho chuỗi trận này."}
              </div>
            </div>
          </div>
        ) : null}

        <div className="dash-card">
          <div className="dash-card-header">
            <div>
              <h4 className="dash-card-title">Nhóm lịch dễ &amp; lịch nặng nổi bật</h4>
              <p className="dash-card-subtitle">
                {incompleteCount > 0
                  ? `${incompleteCount} CLB chưa đủ cửa sổ 5 trận`
                  : "Tất cả 20 CLB đều đủ cửa sổ 5 trận chuẩn"}
              </p>
            </div>
          </div>
          <div className="divide-y divide-hairline max-h-[260px] overflow-y-auto">
            {sortedRows.map((row) => {
              const isSel = row.team === activeRow?.team;
              return (
                <button
                  key={row.team}
                  type="button"
                  onClick={() => onSelectClub(row.team)}
                  className={cn(
                    "w-full text-left px-4 py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors",
                    isSel ? "bg-info-bg/45" : "hover:bg-subtle/60",
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-semibold text-ink-muted w-6">
                      #{row.difficulty_rank}
                    </span>
                    <ClubCrest teamName={row.team} size="xs" />
                    <span className={cn("truncate", isSel ? "font-bold text-info-ink" : "font-medium text-ink")}>
                      {row.team}
                    </span>
                    {!row.complete_window ? (
                      <Badge tone="warning" size="sm">
                        {row.n_matches} trận
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] shrink-0">
                    <span className="text-ink-muted">
                      Elo {row.difficulty !== null ? row.difficulty.toFixed(0) : "—"}
                    </span>
                    <span className="font-semibold text-ink">
                      {row.expected_points !== null ? `${row.expected_points.toFixed(1)}đ` : "—"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
