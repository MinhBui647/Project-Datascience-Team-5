"use client";

import { useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  CHART_FONT_SANS,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl, type SegmentOption } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { TacticalMatchupResponse, TacticalSideMetrics } from "@/types/forecast";

type TacticalTab = "compare" | "details";

const TAB_OPTIONS_DEFAULT: ReadonlyArray<SegmentOption<TacticalTab>> = [
  { value: "compare", label: "7 Chỉ số & Badge" },
  { value: "details", label: "Giữ lợi thế & Nhịp độ H2H" },
];

const TAB_OPTIONS_NO_RESILIENCE: ReadonlyArray<SegmentOption<TacticalTab>> = [
  { value: "compare", label: "7 Chỉ số & Badge" },
  { value: "details", label: "Hiệp 2, Sân bãi & Nhịp độ H2H" },
];

export interface TacticalMatchupPanelProps {
  data?: TacticalMatchupResponse;
  isLoading?: boolean;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  hideHalftimeResilience?: boolean;
}

interface AxisSpec {
  label: string;
  getScore: (side: TacticalSideMetrics) => number;
  formatRaw: (side: TacticalSideMetrics) => string;
}

function safeNum(val: number | null | undefined, fallback = 0): number {
  return typeof val === "number" && Number.isFinite(val) ? val : fallback;
}

function clamp100(val: number | null | undefined): number {
  return Math.max(0, Math.min(100, safeNum(val, 0)));
}

function fmtSigned(val: number | null | undefined): string {
  const n = safeNum(val, 0);
  return n > 0 ? `+${n}` : `${n}`;
}

function fmtFixed(val: number | null | undefined, digits = 2, suffix = ""): string {
  if (typeof val !== "number" || !Number.isFinite(val)) return "—";
  return `${val.toFixed(digits)}${suffix}`;
}

const AXES: ReadonlyArray<AxisSpec> = [
  {
    label: "Áp đảo thế trận",
    getScore: (s) => clamp100(s.dominance_score_100),
    formatRaw: (s) => `Áp đảo ${fmtFixed(s.dominance_pct, 1, "%")}`,
  },
  {
    label: "Bùng nổ Hiệp 2",
    getScore: (s) => clamp100(s.second_half_score_100),
    formatRaw: (s) =>
      `H2 ${fmtSigned(s.second_half_net_goals)} hiệu số (${fmtFixed(s.second_half_goal_share_pct, 0, "%")} bàn H2)`,
  },
  {
    label: "Giữ lợi thế & Ngược dòng",
    getScore: (s) => clamp100(s.resilience_score_100),
    formatRaw: (s) =>
      `Tỷ lệ giữ lợi thế (${fmtFixed(s.lead_hold_pct, 0, "%")}) & Ngược dòng (${fmtFixed(s.comeback_pct, 0, "%")}) trên mẫu trận đã xét`,
  },
  {
    label: "Xâm nhập vòng cấm",
    getScore: (s) => clamp100(s.chance_quality_score_100),
    formatRaw: (s) =>
      s.xg_per_shot !== null && Number.isFinite(s.xg_per_shot)
        ? `${s.xg_per_shot.toFixed(3)} xG/sút`
        : "Chưa có xG/sút",
  },
  {
    label: "Độ sắc bén dứt điểm",
    getScore: (s) => clamp100(s.finishing_score_100),
    formatRaw: (s) => {
      const over =
        s.finishing_over_xg !== null && Number.isFinite(s.finishing_over_xg)
          ? ` (${s.finishing_over_xg >= 0 ? "+" : ""}${s.finishing_over_xg.toFixed(2)} vs xG)`
          : "";
      return `Chuyển hóa ${fmtFixed(s.finishing_conv_pct, 1, "%")}${over}`;
    },
  },
  {
    label: "Ưu thế H2H",
    getScore: (s) => clamp100(s.h2h_edge_score_100),
    formatRaw: (s) => `Điểm H2H ${clamp100(s.h2h_edge_score_100).toFixed(0)}/100`,
  },
  {
    label: "Lợi thế sân bãi",
    getScore: (s) => clamp100(s.venue_score_100),
    formatRaw: (s) => `${fmtFixed(s.venue_raw, 2)} điểm/trận sân này`,
  },
];

function DualProgressRow({
  label,
  hint,
  homeShort,
  awayShort,
  homePct,
  awayPct,
}: {
  label: string;
  hint: string;
  homeShort: string;
  awayShort: string;
  homePct: number;
  awayPct: number;
}) {
  const h = clamp100(homePct);
  const a = clamp100(awayPct);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-ink">{label}</span>
        <span className="text-xs text-ink-muted">{hint}</span>
      </div>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-9 shrink-0 font-mono text-xs font-semibold text-positive-ink">
            {homeShort}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-positive-mark transition-all duration-300"
              style={{ width: `${Math.max(4, h)}%` }}
            />
          </div>
          <span className="w-11 shrink-0 text-right font-mono text-xs tabular-nums text-ink-secondary">
            {h.toFixed(0)}%
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-9 shrink-0 font-mono text-xs font-semibold text-info-ink">
            {awayShort}
          </span>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-info-mark transition-all duration-300"
              style={{ width: `${Math.max(4, a)}%` }}
            />
          </div>
          <span className="w-11 shrink-0 text-right font-mono text-xs tabular-nums text-ink-secondary">
            {a.toFixed(0)}%
          </span>
        </div>
      </div>
    </div>
  );
}

export function TacticalMatchupPanel({
  data,
  isLoading = false,
  theme,
  audienceMode,
  hideHalftimeResilience = false,
}: TacticalMatchupPanelProps) {
  const [tab, setTab] = useState<TacticalTab>("compare");
  const [isNarrow, setIsNarrow] = useState(false);
  const isExpert = audienceMode === "expert";
  const palette = getLabPalette(theme);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const butterflyOption = useMemo<EChartsOption | null>(() => {
    if (!data) return null;
    const { home, away } = data;
    const labels = AXES.map((a) => a.label);
    const homeVals = AXES.map((a) => -Math.round(a.getScore(home)));
    const awayVals = AXES.map((a) => Math.round(a.getScore(away)));

    const series: NonNullable<EChartsOption["series"]> = [
      ...(isNarrow
        ? [
            {
              name: "_category_labels",
              type: "bar" as const,
              barGap: "-100%",
              barMaxWidth: 16,
              silent: true,
              tooltip: { show: false },
              data: labels.map(() => -100),
              itemStyle: { color: "transparent" },
              label: {
                show: true,
                position: "insideTopLeft" as const,
                distance: 0,
                offset: [0, -18],
                formatter: (p: { dataIndex?: number }) =>
                  labels[p.dataIndex ?? 0] ?? "",
                color: palette.textSecondary,
                fontFamily: CHART_FONT_SANS,
                fontSize: 12,
                fontWeight: 600,
              },
            },
          ]
        : []),
      {
        name: home.team_name,
        type: "bar",
        stack: "butterfly",
        barMaxWidth: isNarrow ? 14 : 18,
        data: homeVals,
        itemStyle: {
          color: palette.emerald,
          borderRadius: [4, 0, 0, 4],
        },
        label: {
          show: true,
          position: "left",
          color: palette.emeraldText,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          fontWeight: 600,
          formatter: (p: { value?: unknown }) => {
            const v = Number(p.value ?? 0);
            return Number.isFinite(v) ? String(Math.abs(v)) : "0";
          },
        },
      },
      {
        name: away.team_name,
        type: "bar",
        stack: "butterfly",
        barMaxWidth: isNarrow ? 14 : 18,
        data: awayVals,
        itemStyle: {
          color: palette.violet,
          borderRadius: [0, 4, 4, 0],
        },
        label: {
          show: true,
          position: "right",
          color: palette.violetText,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          fontWeight: 600,
          formatter: (p: { value?: unknown }) => {
            const v = Number(p.value ?? 0);
            return Number.isFinite(v) ? String(Math.abs(v)) : "0";
          },
        },
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { color: palette.borderStrong, width: 1, type: "solid" },
          data: [{ xAxis: 0 }],
          label: { show: false },
        },
      },
    ];

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        position: getSmartTooltipPosition(16) as unknown as NonNullable<
          Exclude<EChartsOption["tooltip"], unknown[] | undefined>
        >["position"],
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const axis = AXES[idx];
          if (!axis) return "";
          const hScore = Math.round(axis.getScore(home));
          const aScore = Math.round(axis.getScore(away));
          return `<div>
            <div style="font-weight:700;margin-bottom:6px">${escapeHtml(axis.label)}</div>
            <div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:3px">
              <span style="color:${palette.emeraldText};font-weight:600">${escapeHtml(home.team_name)}</span>
              <span style="font-family:${CHART_FONT_MONO};font-weight:700">${hScore}/100</span>
            </div>
            <div style="font-size:12px;opacity:0.84;margin-bottom:6px">${escapeHtml(axis.formatRaw(home))}</div>
            <div style="display:flex;justify-content:space-between;gap:14px;margin-bottom:3px">
              <span style="color:${palette.violetText};font-weight:600">${escapeHtml(away.team_name)}</span>
              <span style="font-family:${CHART_FONT_MONO};font-weight:700">${aScore}/100</span>
            </div>
            <div style="font-size:12px;opacity:0.84">${escapeHtml(axis.formatRaw(away))}</div>
          </div>`;
        },
      },
      grid: {
        top: isNarrow ? 28 : 12,
        bottom: 26,
        left: isNarrow ? 38 : 156,
        right: isNarrow ? 38 : 34,
      },
      xAxis: {
        type: "value",
        min: -125,
        max: 125,
        interval: 25,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: isNarrow,
          formatter: (val: number) =>
            Math.abs(val) > 100 ? "" : String(Math.abs(val)),
        },
        axisLine: { show: false },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: labels,
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: {
          show: !isNarrow,
          color: palette.textSecondary,
          fontFamily: CHART_FONT_SANS,
          fontSize: 12,
          fontWeight: 500,
          width: 146,
          overflow: "break",
        },
      },
      series,
    };
  }, [data, theme, palette, isNarrow]);

  const tempoGaugeOption = useMemo<EChartsOption | null>(() => {
    if (!data) return null;
    const tempo = Math.round(clamp100(data.h2h_goal_tempo_score_100));
    return {
      series: [
        {
          type: "gauge",
          startAngle: 180,
          endAngle: 0,
          min: 0,
          max: 100,
          center: ["50%", "60%"],
          radius: "92%",
          splitNumber: 4,
          axisLine: {
            lineStyle: {
              width: 14,
              color: [
                [0.4, palette.emerald],
                [0.72, palette.amber],
                [1, palette.violet],
              ],
            },
          },
          pointer: {
            length: "48%",
            width: 3.5,
            itemStyle: { color: palette.textPrimary },
          },
          anchor: {
            show: true,
            showAbove: true,
            size: 7,
            itemStyle: { color: palette.textPrimary },
          },
          axisTick: { show: false },
          splitLine: {
            length: 8,
            distance: -14,
            lineStyle: { color: palette.surface, width: 2 },
          },
          axisLabel: {
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            distance: -24,
            formatter: (v: number) => (v === 0 || v === 50 || v === 100 ? String(v) : ""),
          },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, "28%"],
            fontSize: 22,
            fontWeight: 700,
            fontFamily: CHART_FONT_MONO,
            color: palette.textPrimary,
            formatter: "{value}",
          },
          title: {
            offsetCenter: [0, "50%"],
            fontSize: 12,
            fontFamily: CHART_FONT_SANS,
            color: palette.textMuted,
          },
          data: [{ value: tempo, name: "Nhịp độ H2H (0–100)" }],
        },
      ],
    };
  }, [data, palette]);

  if (isLoading && !data) {
    return (
      <div className="dash-card animate-pulse">
        <div className="dash-card-header">
          <div className="space-y-1.5">
            <div className="h-4 w-56 rounded bg-subtle" />
            <div className="h-3 w-40 rounded bg-subtle" />
          </div>
          <div className="h-7 w-44 rounded-lg bg-subtle" />
        </div>
        <div className="dash-card-body">
          <div className="h-64 rounded-lg bg-subtle/70" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { home, away } = data;
  const title = isExpert
    ? "Hồ sơ Chiến thuật & Nhịp độ 7 chiều (0–100)"
    : hideHalftimeResilience
      ? "Phân tích Chiến thuật 7 chiều 2 đội"
      : "Phân tích Chiến thuật & Giữ lợi thế 2 đội";
  const tabOptions = hideHalftimeResilience
    ? TAB_OPTIONS_NO_RESILIENCE
    : TAB_OPTIONS_DEFAULT;
  const subtitle =
    data.prediction_mode === "pre_match_replay"
      ? `Chỉ số trước giờ bóng lăn${data.snapshot_date ? ` (${data.snapshot_date})` : ""}`
      : `Phong độ cập nhật${data.snapshot_date ? ` đến ${data.snapshot_date}` : ""} · Mùa ${data.season}`;

  const hasBadges =
    home.badges.length > 0 || data.match_badges.length > 0 || away.badges.length > 0;

  return (
    <section className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">{title}</h3>
          <p className="dash-card-subtitle">{subtitle}</p>
        </div>
        <SegmentedControl
          options={tabOptions}
          value={tab}
          onChange={setTab}
          ariaLabel="Chế độ xem phân tích chiến thuật"
        />
      </div>

      <div className="dash-card-body space-y-4">
        {tab === "compare" ? (
          <>
            {/* Legend + Badges Strip */}
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <ClubCrest teamName={home.team_name} shortCode={home.short_code} size="xs" />
                  <span className="font-semibold text-positive-ink">{home.team_name}</span>
                  <span className="font-mono text-xs text-ink-muted">(Trái)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-ink-muted">(Phải)</span>
                  <span className="font-semibold text-info-ink">{away.team_name}</span>
                  <ClubCrest teamName={away.team_name} shortCode={away.short_code} size="xs" />
                </div>
              </div>

              {hasBadges ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {home.badges.map((b, i) => (
                    <Badge key={`h-${i}`} tone="positive" size="sm">
                      <span className="font-mono font-bold">{home.short_code}:</span> {b}
                    </Badge>
                  ))}
                  {data.match_badges.map((b, i) => (
                    <Badge key={`m-${i}`} tone="neutral" size="sm">
                      {b}
                    </Badge>
                  ))}
                  {away.badges.map((b, i) => (
                    <Badge key={`a-${i}`} tone="info" size="sm">
                      <span className="font-mono font-bold">{away.short_code}:</span> {b}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>

            <EChartBase
              option={butterflyOption}
              height={isNarrow ? 360 : 280}
              ariaLabel={`Biểu đồ đối chiếu 7 chỉ số chiến thuật giữa ${home.team_name} và ${away.team_name}`}
            />
          </>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 ${
              hideHalftimeResilience ? "md:grid-cols-2" : "md:grid-cols-3"
            }`}
          >
            {/* Column 1: Resilience */}
            {!hideHalftimeResilience ? (
            <div className="rounded-lg border border-hairline bg-subtle/40 p-3.5 space-y-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <span>Giữ lợi thế &amp; Ngược dòng</span>
                  <TermHelp term="resilience" />
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Tỷ lệ giữ lợi thế &amp; Ngược dòng trên mẫu trận đã xét
                </p>
              </div>
              <DualProgressRow
                label="Giữ lợi thế dẫn H1"
                hint="Khi dẫn sau 45'"
                homeShort={home.short_code}
                awayShort={away.short_code}
                homePct={home.lead_hold_pct}
                awayPct={away.lead_hold_pct}
              />
              <DualProgressRow
                label="Lội ngược dòng"
                hint="Khi bị dẫn sau 45'"
                homeShort={home.short_code}
                awayShort={away.short_code}
                homePct={home.comeback_pct}
                awayPct={away.comeback_pct}
              />
            </div>
            ) : null}

            {/* Column 2: Second Half & Venue */}
            <div className="rounded-lg border border-hairline bg-subtle/40 p-3.5 space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Hiệp 2 &amp; Sân bãi
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { side: home, label: "Sân nhà", toneCls: "border-positive-border/60 text-positive-ink" },
                  { side: away, label: "Sân khách", toneCls: "border-info-border/60 text-info-ink" },
                ].map(({ side, label, toneCls }) => (
                  <div
                    key={side.team_name}
                    className={`rounded-md border bg-surface/80 p-2.5 space-y-1.5 ${toneCls.split(" ")[0]}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`font-mono text-xs font-bold ${toneCls.split(" ")[1]}`}>
                        {side.short_code}
                      </span>
                      <span className="text-xs text-ink-muted">{label}</span>
                    </div>
                    <dl className="space-y-1 text-xs">
                      <div className="flex justify-between gap-1">
                        <dt className="text-ink-muted">Hiệu số H2</dt>
                        <dd className="font-mono font-semibold tabular-nums text-ink">
                          {fmtSigned(side.second_half_net_goals)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-1">
                        <dt className="text-ink-muted">Tỷ trọng H2</dt>
                        <dd className="font-mono tabular-nums text-ink-secondary">
                          {fmtFixed(side.second_half_goal_share_pct, 0, "%")}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-1">
                        <dt className="text-ink-muted">Chuyển hóa</dt>
                        <dd className="font-mono tabular-nums text-ink-secondary">
                          {fmtFixed(side.finishing_conv_pct, 1, "%")}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-1">
                        <dt className="text-ink-muted">xG / sút</dt>
                        <dd className="font-mono tabular-nums text-ink-secondary">
                          {fmtFixed(side.xg_per_shot, 3)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-1">
                        <dt className="text-ink-muted">Điểm sân này</dt>
                        <dd className="font-mono font-semibold tabular-nums text-ink">
                          {fmtFixed(side.venue_raw, 2)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </div>

            {/* Column 3: H2H Tempo Gauge */}
            <div className="rounded-lg border border-hairline bg-subtle/40 p-3.5 flex flex-col justify-between">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Nhịp độ Bàn thắng H2H
              </div>
              <EChartBase
                option={tempoGaugeOption}
                height={200}
                ariaLabel="Đồng hồ nhịp độ bàn thắng đối đầu lịch sử"
              />
              <div className="text-center text-xs text-ink-secondary font-mono tabular-nums">
                <strong className="text-ink">{fmtFixed(data.h2h_avg_total_goals, 2)}</strong>{" "}
                <span className="font-sans text-ink-muted">bàn/trận</span>
                <span className="mx-1.5 text-ink-muted">·</span>
                <strong className="text-ink">{fmtFixed(data.h2h_over25_pct, 0, "%")}</strong>{" "}
                <span className="font-sans text-ink-muted">trận ≥ 3 bàn</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {data.auto_insights.length > 0 ? (
        <div className="dash-card-footer block">
          <ul className="space-y-1 text-xs text-ink-secondary">
            {data.auto_insights.slice(0, 3).map((insight, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  aria-hidden
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-positive-mark"
                />
                <span>{insight}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
