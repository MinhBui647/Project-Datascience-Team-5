"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { formatMetricLabel, sanitizeAudienceText } from "@/lib/formatters";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type {
  SeasonBoundary,
  SignificanceTestRow,
  TemporalDriftPoint,
} from "@/types/forecast";

type PanelTab = "drift" | "tests";

function toPct(v: number): number {
  return v <= 1 ? v * 100 : v;
}

function formatMetricValue(val: number, metric: string): string {
  const isPct = /(acc|f1|pct|rate)/i.test(metric);
  if (isPct) {
    const pct = Math.abs(val) <= 1 ? val * 100 : val;
    return `${pct.toFixed(1)}%`;
  }
  return val.toFixed(4);
}

function formatMetricDelta(val: number, metric: string, baseScore: number): string {
  const isPct = /(acc|f1|pct|rate)/i.test(metric);
  const sign = val >= 0 ? "+" : "";
  if (isPct) {
    const pp = Math.abs(baseScore) <= 1 ? val * 100 : val;
    return `${sign}${pp.toFixed(2)} pp`;
  }
  return `${sign}${val.toFixed(4)}`;
}

export function SignificanceDriftPanel({
  temporalDrift,
  seasonBoundaries,
  significanceTests,
  theme,
  audienceMode,
}: {
  temporalDrift: TemporalDriftPoint[];
  seasonBoundaries: SeasonBoundary[];
  significanceTests: SignificanceTestRow[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [tab, setTab] = useState<PanelTab>("drift");

  const driftOption = useMemo<EChartsOption | null>(() => {
    if (temporalDrift.length === 0) return null;

    const pointMap = new Map<string, TemporalDriftPoint>();
    for (const pt of temporalDrift) {
      pointMap.set(String(pt.match_index), pt);
    }

    const markLines = seasonBoundaries
      .map((b) => {
        const anchor =
          temporalDrift.find((p) => p.season === b.season) ??
          temporalDrift.find((p) => p.match_index >= b.start_index);
        if (!anchor) return null;
        return {
          xAxis: String(anchor.match_index),
          name: b.season,
        };
      })
      .filter((item): item is { xAxis: string; name: string } => item !== null)
      .slice(1); // omit leftmost chart edge boundary

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? -1;
          const pt = temporalDrift[idx];
          if (!pt) return "";
          return [
            `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(pt.date)} · Mùa ${escapeHtml(pt.season)}</div>`,
            `<div style="font-size:12px;opacity:0.8;margin-bottom:4px">Trận thứ #${escapeHtml(pt.match_index)} (cửa sổ trượt 50 trận)</div>`,
            `<div style="color:${palette.violetText}">${isExpert ? "Rolling Log Loss" : "Sai số xác suất trượt"}: <b>${escapeHtml(pt.rolling_ll.toFixed(4))}</b></div>`,
            `<div style="color:${palette.emeraldText}">${isExpert ? "Rolling Accuracy" : "Độ chính xác trượt"}: <b>${escapeHtml(toPct(pt.rolling_acc).toFixed(1))}%</b></div>`,
          ].join("");
        },
      },
      legend: {
        top: 0,
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 48, left: 54, right: 56, bottom: 36 },
      xAxis: {
        type: "category",
        data: temporalDrift.map((p) => String(p.match_index)),
        axisLabel: {
          interval: Math.max(0, Math.floor(temporalDrift.length / 6) - 1),
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          formatter: (val: string) => pointMap.get(val)?.date.slice(0, 7) ?? val,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: [
        {
          type: "value",
          name: isExpert ? "Log Loss" : "Sai số xác suất",
          nameTextStyle: { color: palette.violetText, fontSize: 12 },
          scale: true,
          axisLabel: {
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            formatter: (v: number) => v.toFixed(2),
          },
          splitLine: { lineStyle: { color: palette.hairline } },
        },
        {
          type: "value",
          name: isExpert ? "Accuracy (%)" : "Đoán đúng (%)",
          nameTextStyle: { color: palette.emeraldText, fontSize: 12 },
          scale: true,
          axisLabel: {
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            formatter: (v: number) => `${v.toFixed(0)}%`,
          },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: isExpert ? "Rolling Log Loss (50 trận)" : "Sai số xác suất trượt (50 trận)",
          type: "line",
          yAxisIndex: 0,
          showSymbol: false,
          lineStyle: { color: palette.violet, width: 2.1 },
          itemStyle: { color: palette.violet },
          data: temporalDrift.map((p) => Number(p.rolling_ll.toFixed(4))),
          markLine:
            markLines.length > 0
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: {
                    type: "dashed",
                    color: palette.borderStrong,
                    width: 1.2,
                  },
                  label: {
                    formatter: "{b}",
                    position: "insideEndTop",
                    color: palette.textMuted,
                    fontFamily: CHART_FONT_MONO,
                    fontSize: 12,
                  },
                  data: markLines,
                }
              : undefined,
        },
        {
          name: isExpert ? "Rolling Accuracy (%)" : "Độ chính xác trượt (%)",
          type: "line",
          yAxisIndex: 1,
          showSymbol: false,
          lineStyle: { color: palette.emerald, width: 2.1 },
          itemStyle: { color: palette.emerald },
          data: temporalDrift.map((p) => Number(toPct(p.rolling_acc).toFixed(2))),
        },
      ],
    };
  }, [temporalDrift, seasonBoundaries, theme, palette, isExpert]);

  const sigCount = significanceTests.filter((t) => t.significant).length;

  return (
    <div className="dash-card flex flex-col">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            {tab === "drift"
              ? isExpert
                ? "Temporal Concept Drift (Rolling 50-Match)"
                : "Độ ổn định mô hình (trượt 50 trận)"
              : isExpert
                ? "Kiểm định Paired Bootstrap (95% CI)"
                : "Bằng chứng thống kê: M3 vượt trội rõ rệt"}
          </h3>
          <p className="dash-card-subtitle">
            {tab === "drift"
              ? isExpert
                ? "Biến thiên Log Loss & Accuracy qua ranh giới từng mùa giải Test"
                : "Biến thiên độ chính xác & sai số xác suất qua ranh giới từng mùa kiểm định"
              : isExpert
                ? "So sánh bắt cặp bootstrap (1.000+ lần lấy mẫu lại) giữa M3, M0 và các mùa"
                : "Kiểm định ghép cặp (Độ tin cậy 95%) qua 1.000+ lần lấy mẫu lại giữa M3 và mốc cơ sở"}
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chế độ biến động theo thời gian hoặc kiểm định ghép cặp"
          value={tab}
          onChange={setTab}
          options={[
            { value: "drift", label: isExpert ? "Concept Drift" : "Biến động theo mùa" },
            {
              value: "tests",
              label: isExpert
                ? `Bootstrap (${significanceTests.length})`
                : `Kiểm định ghép cặp (${significanceTests.length})`,
            },
          ]}
        />
      </div>

      <div className="dash-card-body flex-1">
        {tab === "drift" ? (
          driftOption ? (
            <EChartBase
              option={driftOption}
              height={295}
              ariaLabel="Biểu đồ Temporal Concept Drift trượt 50 trận"
            />
          ) : (
            <div className="h-[295px] grid place-items-center text-xs text-ink-muted">
              {isExpert ? "Chưa có dữ liệu Temporal Concept Drift." : "Chưa có dữ liệu biến động theo mùa."}
            </div>
          )
        ) : significanceTests.length === 0 ? (
          <div className="h-[295px] grid place-items-center text-xs text-ink-muted">
            {isExpert ? "Chưa có kết quả kiểm định Bootstrap." : "Chưa có kết quả kiểm định ghép cặp."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-xs uppercase tracking-wider">
                  <th className="py-2 px-2 text-left">Kiểm định</th>
                  <th className="py-2 px-1.5 text-right">{isExpert ? "Base → New" : "Cơ sở → Mới"}</th>
                  <th className="py-2 px-1.5 text-right">{isExpert ? "Δ & 95% CI" : "Chênh lệch & CI 95%"}</th>
                  <th className="py-2 px-1.5 text-right">{isExpert ? "p-value" : "Độ tin cậy p"}</th>
                  <th className="py-2 px-2 text-right">Kết luận</th>
                </tr>
              </thead>
              <tbody>
                {significanceTests.map((row) => (
                  <tr
                    key={`${row.test_name}-${row.comparison}-${row.metric}`}
                    className="border-b border-hairline/60 hover:bg-subtle/50 align-top"
                  >
                    <td className="py-2.5 px-2">
                      <div className="font-semibold text-ink">
                        {sanitizeAudienceText(row.test_name, isExpert)}{" "}
                        <span className="font-mono text-xs font-normal text-ink-muted">
                          ({formatMetricLabel(row.metric, isExpert)})
                        </span>
                      </div>
                      <div className="text-xs text-ink-secondary">{sanitizeAudienceText(row.comparison, isExpert)}</div>
                      {row.conclusion ? (
                        <div className="text-xs text-ink-muted leading-snug mt-0.5">
                          {sanitizeAudienceText(row.conclusion, isExpert)}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-ink-secondary whitespace-nowrap">
                      {formatMetricValue(row.base_score, row.metric)} →{" "}
                      <strong className="text-ink">
                        {formatMetricValue(row.new_score, row.metric)}
                      </strong>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-ink">
                        {formatMetricDelta(row.delta, row.metric, row.base_score)}
                      </div>
                      <div className="text-xs text-ink-muted">
                        [{formatMetricDelta(row.ci_low, row.metric, row.base_score)},{" "}
                        {formatMetricDelta(row.ci_high, row.metric, row.base_score)}]
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                      {row.p_value < 0.001 ? "< 0.001" : row.p_value.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      <Badge tone={row.significant ? "positive" : "neutral"} size="sm">
                        {row.significant ? "Có ý nghĩa" : "Chưa đủ CI"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="dash-card-footer">
        <span>
          {seasonBoundaries.length > 0
            ? `${seasonBoundaries.length} mùa đánh giá (${seasonBoundaries.map((s) => s.season).join(", ")})`
            : "Chuỗi thời gian đánh giá liên tục"}
        </span>
        <Badge tone={sigCount > 0 ? "positive" : "neutral"} size="sm">
          {sigCount}/{significanceTests.length} kiểm định có ý nghĩa {isExpert ? "(α = 0.05)" : "(độ tin cậy 95%)"}
        </Badge>
      </div>
    </div>
  );
}
