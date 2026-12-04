"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EChartsOption } from "echarts";
import { ArrowUpRight, Compass, History, Lock, SlidersHorizontal } from "lucide-react";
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
import { getClubVisual } from "@/lib/clubs";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { StyleProfileRow, SystemClubIntelResponse } from "@/types/system";

export interface StyleProfilePanelProps {
  data?: SystemClubIntelResponse;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  selectedClub?: string;
  onSelectClub?: (team: string) => void;
}

const JITTER_LANES = [0, 0.55, -0.55, 1.05, -1.05] as const;

function getConditionTone(condition: string | null | undefined, verdict: string | null | undefined) {
  const txt = `${condition ?? ""} ${verdict ?? ""}`.toLowerCase();
  if (txt.includes("fail") || txt.includes("block") || txt.includes("khóa")) {
    return "negative" as const;
  }
  if (
    txt.includes("warn") ||
    txt.includes("conditional") ||
    txt.includes("cảnh báo") ||
    txt.includes("khóa") ||
    txt.includes("0.505") ||
    Boolean(condition)
  ) {
    return "warning" as const;
  }
  return "positive" as const;
}

export function StyleProfilePanel({
  data: propData,
  isLoading: propLoading,
  error: propError,
  onRetry,
  selectedClub: propSelectedClub,
  onSelectClub: propOnSelectClub,
}: StyleProfilePanelProps) {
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

  const styleRows = useMemo<StyleProfileRow[]>(() => {
    return data?.style_rows ?? [];
  }, [data?.style_rows]);

  const activeRow = useMemo<StyleProfileRow | undefined>(() => {
    return styleRows.find((r) => r.team === selectedClub) ?? styleRows[0];
  }, [styleRows, selectedClub]);

  const axis1Rows = useMemo(() => {
    return styleRows
      .filter((r): r is StyleProfileRow & { axis1: number } => typeof r.axis1 === "number" && Number.isFinite(r.axis1))
      .sort((a, b) => a.axis1 - b.axis1);
  }, [styleRows]);

  const spectrumOption = useMemo<EChartsOption | null>(() => {
    if (axis1Rows.length === 0) return null;

    let maxAbs = 1;
    for (const r of axis1Rows) {
      const abs = Math.abs(r.axis1);
      if (abs > maxAbs) maxAbs = abs;
    }
    const bound = Number((Math.ceil((maxAbs + 0.35) * 10) / 10).toFixed(1));

    // Render non-selected points first, selected club on top
    const orderedPoints = axis1Rows.map((row, idx) => {
      const lane = JITTER_LANES[idx % JITTER_LANES.length] ?? 0;
      const isSel = row.team === activeRow?.team;
      const code = getClubVisual(row.team).clubId;
      return {
        row,
        isSel,
        point: {
          value: [Number(row.axis1.toFixed(3)), lane],
          teamName: row.team,
          symbolSize: isSel ? 18 : 11,
          itemStyle: {
            color: isSel
              ? palette.emerald
              : row.axis1 >= 0
                ? palette.sky
                : palette.violet,
            borderColor: isSel ? palette.textPrimary : palette.surface,
            borderWidth: isSel ? 2.5 : 1.5,
            opacity: isSel ? 1 : 0.85,
          },
          label: {
            show: true,
            position: lane >= 0 ? ("top" as const) : ("bottom" as const),
            distance: isSel ? 7 : 4,
            formatter: isSel ? row.team : code,
            fontFamily: isSel ? CHART_FONT_SANS : CHART_FONT_MONO,
            fontSize: isSel ? 11.5 : 9.5,
            fontWeight: isSel ? 700 : 500,
            color: isSel ? palette.emerald : palette.textSecondary,
          },
        },
      };
    });

    orderedPoints.sort((a, b) => Number(a.isSel) - Number(b.isSel));

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
          const item =
            typeof p.dataIndex === "number" ? orderedPoints[p.dataIndex] : undefined;
          if (!item) return "";
          const { row } = item;
          const profileHtml = row.profile
            ? `<div style="margin-top:4px;font-size:11px;color:${palette.textSecondary}">${escapeHtml(row.profile)}</div>`
            : "";
          return `
            <div style="font-weight:700;margin-bottom:3px">${escapeHtml(row.team)}</div>
            <div>Điểm Trục 1 (axis1): <strong style="font-family:${CHART_FONT_MONO}">${row.axis1 >= 0 ? "+" : ""}${row.axis1.toFixed(2)}</strong></div>
            <div>Số trận phân tích: <strong style="font-family:${CHART_FONT_MONO}">${row.n_matches}</strong></div>
            ${profileHtml}
          `;
        },
      },
      grid: { top: 28, left: 28, right: 28, bottom: 44 },
      xAxis: {
        type: "value",
        min: -bound,
        max: bound,
        name: "Trục 1 (axis1) — Phổ lối chơi 1D: Trực diện / Phản công (←) ↔ Kiểm soát / Áp đặt (→)",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: {
          color: palette.textMuted,
          fontSize: 11,
          fontFamily: CHART_FONT_SANS,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
          formatter: (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      yAxis: {
        type: "value",
        min: -1.65,
        max: 1.65,
        show: false,
      },
      series: [
        {
          name: "Phổ lối chơi 1D (axis1)",
          type: "scatter",
          data: orderedPoints.map((p) => p.point),
          markLine: {
            silent: true,
            symbol: "none",
            data: [
              {
                xAxis: 0,
                lineStyle: { color: palette.borderStrong, type: "dashed", width: 1.5 },
                label: { show: false },
              },
              {
                yAxis: 0,
                lineStyle: { color: palette.hairline, type: "solid", width: 1 },
                label: { show: false },
              },
            ],
          },
        },
      ],
    };
  }, [axis1Rows, activeRow?.team, theme, palette]);

  // Keep a lookup matching the exact point order used in spectrumOption
  const spectrumTeamOrder = useMemo(() => {
    const ordered = axis1Rows.map((row) => ({
      team: row.team,
      isSel: row.team === activeRow?.team,
    }));
    ordered.sort((a, b) => Number(a.isSel) - Number(b.isSel));
    return ordered.map((x) => x.team);
  }, [axis1Rows, activeRow?.team]);

  const spectrumEvents = useMemo(
    () => ({
      click: (params: unknown) => {
        const p = params as { dataIndex?: number };
        if (typeof p.dataIndex === "number") {
          const team = spectrumTeamOrder[p.dataIndex];
          if (team) onSelectClub(team);
        }
      },
    }),
    [spectrumTeamOrder, onSelectClub],
  );

  const zScoreOption = useMemo<EChartsOption | null>(() => {
    if (!activeRow || activeRow.metrics.length === 0) return null;

    const metrics = [...activeRow.metrics];
    const labels = metrics.map((m) => m.label);

    let maxAbs = 2.0;
    for (const m of metrics) {
      const abs = Math.abs(m.z_score);
      if (abs > maxAbs) maxAbs = abs;
    }
    const xBound = Number((Math.ceil((maxAbs + 0.3) * 2) / 2).toFixed(1));

    const barData = metrics.map((m) => {
      const isPos = m.z_score >= 0;
      return {
        value: Number(m.z_score.toFixed(2)),
        itemStyle: {
          color: isPos ? palette.emerald : palette.violet,
          borderRadius: isPos ? [0, 4, 4, 0] : [4, 0, 0, 4],
        },
        label: {
          show: true,
          position: isPos ? ("right" as const) : ("left" as const),
          distance: 6,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
          color: isPos ? palette.emerald : palette.violet,
          formatter: () => `${isPos ? "+" : ""}${m.z_score.toFixed(2)}`,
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
          const metric = metrics[idx];
          if (!metric) return "";

          const zColor = metric.z_score >= 0 ? palette.emerald : palette.violet;
          const sign = metric.z_score >= 0 ? "+" : "";
          const rankStr = metric.rank > 0 ? `#${metric.rank}/20` : "—";
          const expertNote = isExpert
            ? `<div style="margin-top:2px;font-size:11px;color:${palette.textMuted}">Mã chỉ số: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(metric.key)}</span></div>`
            : "";

          return `
            <div style="font-weight:700;margin-bottom:4px">${escapeHtml(metric.label)}</div>
            <div>CLB: <strong>${escapeHtml(activeRow.team)}</strong></div>
            <div>Z-score (so với nhóm cùng tầm Elo): <strong style="color:${zColor};font-family:${CHART_FONT_MONO}">${sign}${metric.z_score.toFixed(2)}</strong></div>
            <div>Thứ hạng giải đấu: <strong style="font-family:${CHART_FONT_MONO}">${rankStr}</strong></div>
            ${expertNote}
          `;
        },
      },
      grid: { top: 18, left: 164, right: 48, bottom: 40 },
      xAxis: {
        type: "value",
        min: -xBound,
        max: xBound,
        name: "Z-score so với nhóm cùng tầm Elo",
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
          formatter: (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v.toFixed(1)),
        },
        splitLine: {
          lineStyle: { color: palette.hairline, type: "dashed" },
        },
      },
      yAxis: {
        type: "category",
        data: labels,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_SANS,
          fontSize: 11,
        },
      },
      series: [
        {
          name: "Z-score lối chơi",
          type: "bar",
          barWidth: 14,
          data: barData,
          markLine: {
            silent: true,
            symbol: "none",
            data: [
              {
                xAxis: 0,
                lineStyle: { color: palette.borderStrong, width: 1.5, type: "solid" },
                label: { show: false },
              },
            ],
          },
        },
      ],
    };
  }, [activeRow, theme, isExpert, palette]);

  if (isLoading) {
    return <LoadingSkeleton variant="overview" />;
  }

  if (error) {
    return (
      <ErrorBanner
        title="Không thể tải hồ sơ phong cách thi đấu"
        message={error instanceof Error ? error.message : "Đã xảy ra lỗi khi gọi API."}
        onRetry={handleRetry}
      />
    );
  }

  if (!data || !data.available || styleRows.length === 0 || !activeRow) {
    return (
      <div className="dash-card">
        <EmptyState
          title="Chưa có dữ liệu phong cách thi đấu (Mô-đun 2)"
          description="Kiểm tra file style_profiles.csv hoặc trạng thái dữ liệu tại tab Readiness."
          onReset={() => setActiveTab("readiness")}
          resetLabel="Mở tab Readiness"
        />
      </div>
    );
  }

  const conditionText =
    data.style_condition ?? data.readiness_verdict ?? "Khóa Trục 2 theo Readiness";

  return (
    <div className="space-y-5">
      <div className="dash-card">
        <div className="dash-card-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Compass size={16} className="text-info-mark shrink-0" />
              <h3 className="dash-card-title">Phổ phong cách thi đấu 1D (axis1)</h3>
              <button
                type="button"
                onClick={() => setActiveTab("readiness")}
                className="inline-flex items-center gap-1 cursor-pointer group"
                title="Nhảy tới tab Readiness để xem kiểm định ổn định PCA"
              >
                <Badge
                  tone={getConditionTone(data.style_condition, data.readiness_verdict)}
                  size="sm"
                >
                  Readiness: {conditionText}
                  <ArrowUpRight size={11} className="opacity-75 group-hover:translate-x-0.5 transition-transform" />
                </Badge>
              </button>
            </div>
            <p className="dash-card-subtitle mt-0.5">
              Vị trí 20 CLB trên trục đặc trưng duy nhất đạt chuẩn ổn định (axis1). Bấm vào điểm bất kỳ để đổi CLB phân tích.
            </p>
          </div>

          <select
            aria-label="Chọn câu lạc bộ xem phong cách"
            value={activeRow.team}
            onChange={(e) => onSelectClub(e.target.value)}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-positive-mark cursor-pointer"
          >
            {styleRows.map((r) => (
              <option key={r.team} value={r.team}>
                {r.team}
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="rounded-xl border border-warning-border bg-warning-bg/55 px-4 py-3 text-xs text-warning-ink flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Lock size={15} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  Chỉ hiển thị 1 trục duy nhất (axis1) — Trục 2 đã bị khóa
                </div>
                <p className="opacity-90 mt-0.5">
                  Kiểm định độ ổn định liên mùa của Trục 2 đạt{" "}
                  <strong className="font-mono">0.505 &lt; 0.7</strong> (dưới ngưỡng tin cậy tối thiểu), do đó hệ thống chủ động khóa biểu đồ 2D để tránh diễn giải sai lệch lối chơi.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("readiness")}
              className="rounded-lg border border-warning-border bg-surface px-3 py-1.5 text-[11px] font-semibold text-ink hover:bg-subtle cursor-pointer shrink-0"
            >
              Xem kiểm định tại Tab Readiness →
            </button>
          </div>

          {spectrumOption ? (
            <EChartBase
              option={spectrumOption}
              height={220}
              onEvents={spectrumEvents}
              ariaLabel="Biểu đồ phổ phong cách 1D axis1 của 20 câu lạc bộ"
            />
          ) : (
            <EmptyState
              title="Trục axis1 hiện chưa khả dụng"
              description="Không có CLB nào đủ ngưỡng usable_axes = 1 trong dữ liệu hiện tại."
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="dash-card xl:col-span-8">
          <div className="dash-card-header">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal size={16} className="text-positive-mark shrink-0" />
              <div>
                <h4 className="dash-card-title">
                  13 chỉ số phong cách của {activeRow.team} (Z-Score)
                </h4>
                <p className="dash-card-subtitle">
                  So sánh lệch chuẩn so với nhóm đội cùng tầm Elo (Xanh: vượt chuẩn z ≥ 0 · Tím: dưới chuẩn z &lt; 0)
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <Badge tone="positive" size="sm">z ≥ 0</Badge>
              <Badge tone="info" size="sm">z &lt; 0</Badge>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            {zScoreOption ? (
              <EChartBase
                option={zScoreOption}
                height={420}
                ariaLabel={`Biểu đồ 13 chỉ số Z-score phong cách thi đấu của ${activeRow.team}`}
              />
            ) : (
              <EmptyState
                title="Chưa có 13 chỉ số chi tiết"
                description="Không tìm thấy danh sách metrics cho CLB đang chọn."
              />
            )}
          </div>
        </div>

        <div className="xl:col-span-4 space-y-5">
          <div className="dash-card">
            <div className="dash-card-header">
              <div className="flex items-center gap-2.5">
                <ClubCrest teamName={activeRow.team} size="md" />
                <div>
                  <h4 className="dash-card-title">Giống đội nào trong lịch sử</h4>
                  <p className="dash-card-subtitle">
                    Đối chiếu vector 13 chỉ số phong cách ({activeRow.n_matches} trận mùa {activeRow.season})
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl border border-hairline bg-subtle/60 p-3.5">
                <div className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold">
                  Chân dung lối chơi
                </div>
                <p className="text-xs text-ink mt-1.5 leading-relaxed">
                  {activeRow.profile || "Chưa có mô tả phong cách cho CLB này."}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider">
                    <History size={13} /> Mẫu hình tương đồng nhất
                  </span>
                  {activeRow.similar_distance !== null ? (
                    <span className="font-mono text-ink-secondary">
                      Khoảng cách d = {activeRow.similar_distance.toFixed(2)}
                    </span>
                  ) : null}
                </div>

                <div className="rounded-xl border border-positive-border bg-positive-bg/45 px-3.5 py-2.5">
                  <div className="text-[10.5px] text-positive-ink font-semibold uppercase">
                    Tương đồng #1
                  </div>
                  <div className="text-sm font-bold text-ink mt-0.5">
                    {activeRow.similar_1 ?? "Chưa xác định"}
                  </div>
                </div>

                <div className="rounded-xl border border-hairline bg-subtle/60 px-3.5 py-2.5">
                  <div className="text-[10.5px] text-ink-muted font-semibold uppercase">
                    Tương đồng #2
                  </div>
                  <div className="text-sm font-semibold text-ink mt-0.5">
                    {activeRow.similar_2 ?? "Chưa xác định"}
                  </div>
                </div>
              </div>

              {activeRow.axis1 !== null ? (
                <div className="flex items-center justify-between rounded-xl border border-hairline bg-subtle/40 px-3.5 py-2.5 text-xs">
                  <span className="text-ink-muted">Tọa độ Trục 1 (axis1)</span>
                  <span className="font-mono font-bold text-ink">
                    {activeRow.axis1 >= 0 ? "+" : ""}
                    {activeRow.axis1.toFixed(2)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
