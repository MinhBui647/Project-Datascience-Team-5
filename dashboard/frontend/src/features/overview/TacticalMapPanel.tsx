"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import type { CustomSeriesRenderItemReturn, EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
  type LabChartPalette,
} from "@/components/charts/chartTheme";
import { getClubVisual } from "@/lib/clubs";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClubTacticalPoint, LeagueTacticalMapResponse } from "@/types/forecast";

export interface TacticalMapPanelProps {
  data?: LeagueTacticalMapResponse;
  isLoading?: boolean;
  selectedClub: string;
  onSelectClub: (team: string) => void;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  headerSlot?: ReactNode;
}

type ZoneKey = "ucl" | "uel" | "relegation" | "midtable";

const ZONE_META: ReadonlyArray<{ key: ZoneKey; label: string }> = [
  { key: "ucl", label: "Top 4 (UCL)" },
  { key: "uel", label: "Cúp Châu Âu (UEL)" },
  { key: "midtable", label: "Giữa bảng" },
  { key: "relegation", label: "Nhóm trụ hạng" },
];

function normalizeZone(zone: string): ZoneKey {
  if (zone === "ucl" || zone === "uel" || zone === "relegation") return zone;
  return "midtable";
}

function getZoneColor(zone: ZoneKey, palette: LabChartPalette): string {
  switch (zone) {
    case "ucl":
      return palette.emerald;
    case "uel":
      return palette.violet;
    case "relegation":
      return palette.rose;
    default:
      return palette.neutral;
  }
}

function clamp100(val: number | null | undefined): number {
  return typeof val === "number" && Number.isFinite(val)
    ? Math.max(0, Math.min(100, val))
    : 0;
}

function getBubbleSize(chanceQualityScore: number): number {
  const ratio = clamp100(chanceQualityScore) / 100;
  return Math.round(26 + ratio * 12);
}

interface LogoDatum {
  value: [number, number, number];
  teamName: string;
  club: ClubTacticalPoint;
  size: number;
}

export function TacticalMapPanel({
  data,
  isLoading = false,
  selectedClub,
  onSelectClub,
  theme,
  audienceMode,
  headerSlot,
}: TacticalMapPanelProps) {
  const isExpert = audienceMode === "expert";
  const palette = getLabPalette(theme);

  const option = useMemo<EChartsOption | null>(() => {
    const clubs = data?.clubs;
    if (!clubs || clubs.length === 0) return null;

    // Render non-selected clubs first and selected club last so it stays on top
    const orderedClubs = [...clubs].sort((a, b) => {
      const aSel = a.team_name === selectedClub ? 1 : 0;
      const bSel = b.team_name === selectedClub ? 1 : 0;
      return aSel - bSel;
    });

    const logoData: LogoDatum[] = orderedClubs.map((club) => {
      const x = Number(clamp100(club.dominance_score_100).toFixed(1));
      const y = Number(clamp100(club.finishing_score_100).toFixed(1));
      const size = getBubbleSize(club.chance_quality_score_100);
      return {
        value: [x, y, size],
        teamName: club.team_name,
        club,
        size,
      };
    });

    const quadrantLabelStyle = {
      fill: palette.textMuted,
      font: `600 12px ${CHART_FONT_SANS}`,
      opacity: 0.8,
    };

    const gridLeft = 64;
    const gridRight = 32;
    const gridTop = 26;
    const gridBottom = 56;

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16),
        trigger: "item",
        formatter: (params: unknown) => {
          const d = (params as { data?: { club?: ClubTacticalPoint } })?.data;
          const club = d?.club;
          if (!club) return "";

          const visual = getClubVisual(club.team_name);
          const slug = club.logo_slug ?? visual.logoSlug;
          const crestHtml = slug
            ? `<img src="/club-logos/${escapeHtml(slug)}.png" alt="" style="width:18px;height:18px;object-fit:contain;border-radius:9999px;background:#fff;padding:1px;border:1px solid ${palette.hairline};flex-shrink:0" />`
            : "";

          const xgShot =
            club.xg_per_shot !== null && Number.isFinite(club.xg_per_shot)
              ? club.xg_per_shot.toFixed(3)
              : "—";
          const domScore = clamp100(club.dominance_score_100).toFixed(0);
          const domPct = Number.isFinite(club.dominance_pct)
            ? club.dominance_pct.toFixed(1)
            : "0.0";
          const finScore = clamp100(club.finishing_score_100).toFixed(0);
          const finConv = Number.isFinite(club.finishing_conv_pct)
            ? club.finishing_conv_pct.toFixed(1)
            : "0.0";
          const cqScore = clamp100(club.chance_quality_score_100).toFixed(0);

          const badgesHtml =
            club.badges && club.badges.length > 0
              ? `<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px">
                  ${club.badges
                    .slice(0, 3)
                    .map(
                      (b) =>
                        `<span style="font-size:12px;padding:2px 6px;border-radius:4px;background:${palette.subtle};border:1px solid ${palette.hairline}">${escapeHtml(b)}</span>`,
                    )
                    .join("")}
                </div>`
              : "";

          return `<div>
            <div style="display:flex;align-items:center;gap:6px;font-weight:700;margin-bottom:5px">
              ${crestHtml}
              <span style="font-family:${CHART_FONT_MONO};opacity:0.75">#${club.rank}</span>
              <span>${escapeHtml(club.team_name)}</span>
            </div>
            <div style="display:grid;grid-template-columns:auto auto;gap:3px 14px;font-size:12px">
              <span style="opacity:0.8">Áp đảo thế trận:</span>
              <span style="font-family:${CHART_FONT_MONO};font-weight:600;text-align:right">${domScore}/100 (${domPct}%)</span>
              <span style="opacity:0.8">Sắc bén dứt điểm:</span>
              <span style="font-family:${CHART_FONT_MONO};font-weight:600;text-align:right">${finScore}/100 (${finConv}%)</span>
              <span style="opacity:0.8">Chất lượng cơ hội:</span>
              <span style="font-family:${CHART_FONT_MONO};font-weight:600;text-align:right">${cqScore}/100 (${xgShot} ${isExpert ? "xG/sút" : "bàn kỳ vọng/sút"})</span>
            </div>
            ${badgesHtml}
          </div>`;
        },
      },
      grid: {
        top: gridTop,
        bottom: gridBottom,
        left: gridLeft,
        right: gridRight,
      },
      xAxis: {
        type: "value",
        min: 0,
        max: 100,
        interval: 25,
        name: "Áp đảo Thế trận & Ép sân (0–100)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_SANS,
          fontSize: 12,
          fontWeight: 600,
        },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        interval: 25,
        name: "Độ Sắc bén Dứt điểm (0–100)",
        nameLocation: "middle",
        nameGap: 42,
        nameTextStyle: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_SANS,
          fontSize: 12,
          fontWeight: 600,
        },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      graphic: [
        {
          type: "text",
          left: gridLeft + 10,
          top: gridTop + 8,
          silent: true,
          style: { text: "Chơi phản công / Sắc bén", ...quadrantLabelStyle },
        },
        {
          type: "text",
          right: gridRight + 10,
          top: gridTop + 8,
          silent: true,
          style: { text: "Áp đảo & Sát thủ", ...quadrantLabelStyle },
        },
        {
          type: "text",
          left: gridLeft + 10,
          bottom: gridBottom + 10,
          silent: true,
          style: { text: "Ít ép sân & Dứt điểm yếu", ...quadrantLabelStyle },
        },
        {
          type: "text",
          right: gridRight + 10,
          bottom: gridBottom + 10,
          silent: true,
          style: { text: "Ép sân nhưng phung phí", ...quadrantLabelStyle },
        },
      ],
      series: [
        {
          name: "QuadrantRef",
          type: "scatter",
          silent: true,
          tooltip: { show: false },
          symbolSize: 0,
          data: [[50, 50]],
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: {
              color: palette.borderStrong,
              type: "dashed",
              width: 1,
            },
            label: { show: false },
            data: [{ xAxis: 50 }, { yAxis: 50 }],
          },
        },
        {
          name: "CLB",
          type: "custom",
          coordinateSystem: "cartesian2d",
          z: 5,
          data: logoData,
          renderItem: (params, api) => {
            const datum = logoData[params.dataIndex];
            if (!datum) return null;

            const club = datum.club;
            const coord = api.coord([api.value(0), api.value(1)]);
            const r = Math.round(datum.size / 2);
            const zone = normalizeZone(club.zone);
            const zoneColor = getZoneColor(zone, palette);
            const visual = getClubVisual(club.team_name);
            const slug = club.logo_slug ?? visual.logoSlug;
            const isSelected = club.team_name === selectedClub;
            const imgHalf = Math.round(r * 0.74);

            const children: CustomSeriesRenderItemReturn[] = [];

            if (isSelected) {
              children.push(
                {
                  type: "circle",
                  silent: true,
                  shape: { cx: 0, cy: 0, r: r + 4.5 },
                  style: {
                    fill: zoneColor,
                    opacity: 0.16,
                  },
                },
                {
                  type: "circle",
                  silent: true,
                  shape: { cx: 0, cy: 0, r: r + 5.5 },
                  style: {
                    fill: "transparent",
                    stroke: zoneColor,
                    lineWidth: 2,
                    lineDash: [4, 3],
                  },
                },
              );
            }

            children.push({
              type: "circle",
              shape: { cx: 0, cy: 0, r },
              style: {
                fill: slug ? "#FFFFFF" : visual.crestBg,
                stroke: zoneColor,
                lineWidth: isSelected ? 2.8 : 2,
                shadowBlur: isSelected ? 10 : 4,
                shadowColor: isSelected ? zoneColor : "rgba(15, 23, 42, 0.14)",
                shadowOffsetY: 1,
              },
            });

            if (slug) {
              children.push({
                type: "image",
                style: {
                  image: `/club-logos/${slug}.png`,
                  x: -imgHalf,
                  y: -imgHalf,
                  width: imgHalf * 2,
                  height: imgHalf * 2,
                },
              });
            } else {
              children.push({
                type: "text",
                style: {
                  text: club.short_code,
                  fill: visual.crestText,
                  font: `700 12px ${CHART_FONT_MONO}`,
                  align: "center",
                  verticalAlign: "middle",
                },
              });
            }

            if (isSelected) {
              children.push({
                type: "text",
                silent: true,
                style: {
                  text: club.short_code,
                  x: 0,
                  y: r + 14,
                  fill: palette.textPrimary,
                  font: `700 12px ${CHART_FONT_MONO}`,
                  align: "center",
                  verticalAlign: "middle",
                },
              });
            }

            return {
              type: "group",
              x: coord[0],
              y: coord[1],
              children,
            };
          },
        },
      ],
    } as EChartsOption;
  }, [data, selectedClub, theme, palette, isExpert]);

  const handleChartClick = useCallback(
    (params: unknown) => {
      const teamName = (params as { data?: { teamName?: string } })?.data?.teamName;
      if (typeof teamName === "string" && teamName.length > 0) {
        onSelectClub(teamName);
      }
    },
    [onSelectClub],
  );

  const chartEvents = useMemo(
    () => ({
      click: handleChartClick,
    }),
    [handleChartClick],
  );

  if (isLoading && !data) {
    return (
      <section className="dash-card animate-pulse">
        <div className="dash-card-header">
          <div className="space-y-1.5">
            <div className="h-4 w-64 rounded bg-subtle" />
            <div className="h-3 w-48 rounded bg-subtle" />
          </div>
          {headerSlot}
        </div>
        <div className="dash-card-body">
          <div className="h-[400px] rounded-lg bg-subtle/70" />
        </div>
      </section>
    );
  }

  if (!data) return null;

  const title = isExpert
    ? `Bản đồ Chiến thuật ${data.clubs.length} CLB (Dominance × Finishing)`
    : `Bản đồ Phong cách Thi đấu Mùa ${data.season}`;
  const subtitle = data.as_of_date
    ? `Tổng hợp đến ${data.as_of_date} · Kích thước logo = Chất lượng cơ hội (0–100) · Viền màu = Nhóm BXH · Nhấn vào logo CLB để chọn`
    : "Kích thước logo = Chất lượng cơ hội (0–100) · Viền màu = Nhóm BXH · Nhấn vào logo CLB để chọn";

  return (
    <section className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">{title}</h3>
          <p className="dash-card-subtitle">{subtitle}</p>
        </div>
        {headerSlot}
      </div>

      <div className="dash-card-body space-y-3">
        {data.clubs.length === 0 ? (
          <div className="flex h-[400px] items-center justify-center rounded-lg border border-dashed border-hairline text-xs text-ink-muted">
            Chưa có đủ dữ liệu trận đấu để dựng bản đồ chiến thuật mùa {data.season}.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                {ZONE_META.map(({ key, label }) => (
                  <span key={key} className="inline-flex items-center gap-1.5 text-ink-secondary">
                    <span
                      aria-hidden
                      className="h-3 w-3 rounded-full border-2 bg-white"
                      style={{ borderColor: getZoneColor(key, palette) }}
                    />
                    {label}
                  </span>
                ))}
              </div>
              {selectedClub ? (
                <span className="text-xs text-ink-muted">
                  Đang chọn:{" "}
                  <strong className="font-semibold text-ink">{selectedClub}</strong>
                </span>
              ) : null}
            </div>

            <EChartBase
              option={option}
              height={400}
              onEvents={chartEvents}
              ariaLabel={`Bản đồ chiến thuật ${data.clubs.length} câu lạc bộ Ngoại Hạng Anh mùa ${data.season}`}
            />
          </>
        )}
      </div>
    </section>
  );
}
