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
import { Badge } from "@/components/ui/Badge";
import { sanitizeAudienceText } from "@/lib/formatters";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { DrawTuningRow, PostProcessingRow } from "@/types/forecast";

function formatPostProcessConfig(config: string, isExpert: boolean): string {
  if (isExpert) return config;
  const lower = config.toLowerCase();
  if (lower.includes("temp") || lower.includes("t*") || /\bt=/.test(lower)) {
    return "Hiệu chuẩn độ tự tin";
  }
  if (lower.includes("draw") || lower.includes("w_draw") || lower.includes("thresh")) {
    return "Điều chỉnh ưu tiên Hòa";
  }
  if (lower.includes("base") || lower.includes("raw") || lower.includes("argmax")) {
    return "Mốc gốc (Chọn kết quả cao nhất)";
  }
  return sanitizeAudienceText(config, false);
}

function toPct(v: number): number {
  return v <= 1 ? v * 100 : v;
}

function verdictTone(verdict: string): "positive" | "warning" | "neutral" {
  const v = verdict.toLowerCase();
  if (/tốt|cải thiện|tăng|giữ|pass|win|better|improve/.test(v)) return "positive";
  if (/giảm|kém|warning|trade|đánh đổi/.test(v)) return "warning";
  return "neutral";
}

export function PostProcessingChart({
  drawTuning,
  postProcessing,
  bestWDraw,
  optTemperature,
  valSeason,
  holdoutSeasons,
  theme,
  audienceMode,
}: {
  drawTuning: DrawTuningRow[];
  postProcessing: PostProcessingRow[];
  bestWDraw: number;
  optTemperature: number;
  valSeason: string;
  holdoutSeasons: string[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const amberText = theme === "dark" ? "#FBBF24" : "#92400E";
  const skyText = theme === "dark" ? "#38BDF8" : "#0369A1";

  const sortedTuning = useMemo(
    () => [...drawTuning].sort((a, b) => a.w_draw - b.w_draw),
    [drawTuning],
  );

  const bestLabel = useMemo(() => {
    if (sortedTuning.length === 0) return bestWDraw.toFixed(2);
    let closest = sortedTuning[0]!;
    let minDiff = Math.abs(closest.w_draw - bestWDraw);
    for (const r of sortedTuning) {
      const diff = Math.abs(r.w_draw - bestWDraw);
      if (diff < minDiff) {
        minDiff = diff;
        closest = r;
      }
    }
    return closest.w_draw.toFixed(2);
  }, [sortedTuning, bestWDraw]);

  const option = useMemo<EChartsOption | null>(() => {
    if (sortedTuning.length === 0) return null;

    const xLabels = sortedTuning.map((r) => r.w_draw.toFixed(2));
    const macroF1Series = sortedTuning.map((r) => Number(toPct(r.macro_f1).toFixed(2)));
    const accSeries = sortedTuning.map((r) => Number(toPct(r.accuracy).toFixed(2)));
    const drawRecallSeries = sortedTuning.map((r) =>
      Number(toPct(r.draw_recall).toFixed(2)),
    );

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? -1;
          const row = sortedTuning[idx];
          if (!row) return "";
          const isBest = Math.abs(row.w_draw - bestWDraw) < 0.015;
          return [
            isExpert
              ? `<div style="font-weight:600;margin-bottom:4px">Hệ số lớp Hòa w_draw = ${escapeHtml(row.w_draw.toFixed(2))}${isBest ? ` <span style="color:${palette.violetText}">(w*)</span>` : ""}</div>`
              : `<div style="font-weight:600;margin-bottom:4px">Mức ưu tiên Hòa: ${escapeHtml(row.w_draw.toFixed(2))}${isBest ? ` <span style="color:${palette.violetText}">(Mức tối ưu)</span>` : ""}</div>`,
            `<div style="color:${palette.emeraldText}">${isExpert ? "Macro-F1" : "Cân bằng 3 kết quả"}: <b>${escapeHtml(toPct(row.macro_f1).toFixed(1))}%</b></div>`,
            `<div style="color:${skyText}">${isExpert ? "Accuracy" : "Độ chính xác"}: <b>${escapeHtml(toPct(row.accuracy).toFixed(1))}%</b></div>`,
            `<div style="color:${amberText}">${isExpert ? "Recall Hòa" : "Bắt đúng Hòa"}: <b>${escapeHtml(toPct(row.draw_recall).toFixed(1))}%</b>${isExpert ? ` · Precision Hòa: <b>${escapeHtml(toPct(row.draw_precision).toFixed(1))}%</b>` : ""}</div>`,
            `<div style="margin-top:4px;font-size:12px;opacity:0.85">Số trận dự đoán Hòa: <b>${escapeHtml(row.n_draw_pred.toLocaleString("vi-VN"))}</b></div>`,
          ].join("");
        },
      },
      legend: {
        top: 0,
        itemGap: 12,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 52, left: 50, right: 18, bottom: 42 },
      xAxis: {
        type: "category",
        data: xLabels,
        name: isExpert ? "Trọng số quyết định Hòa (w_draw)" : "Mức ưu tiên chọn kết quả Hòa",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "value",
        scale: true,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          formatter: (v: number) => `${v.toFixed(0)}%`,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: isExpert ? "Macro-F1 (%)" : "Cân bằng 3 kết quả (%)",
          type: "line",
          symbol: "circle",
          symbolSize: 5,
          lineStyle: { color: palette.emerald, width: 2.5 },
          itemStyle: { color: palette.emerald },
          data: macroF1Series,
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: {
              type: "dashed",
              color: palette.violet,
              width: 1.6,
            },
            label: {
              formatter: isExpert ? `w* = ${bestWDraw.toFixed(2)}` : "Mức tối ưu",
              position: "start",
              distance: -12,
              color: palette.violetText,
              fontFamily: CHART_FONT_MONO,
              fontSize: 12,
            },
            data: [{ xAxis: bestLabel }],
          },
        },
        {
          name: isExpert ? "Accuracy (%)" : "Độ chính xác (%)",
          type: "line",
          symbol: "circle",
          symbolSize: 5,
          lineStyle: { color: palette.sky, width: 2.0 },
          itemStyle: { color: palette.sky },
          data: accSeries,
        },
        {
          name: isExpert ? "Recall Hòa (%)" : "Bắt đúng Hòa (%)",
          type: "line",
          symbol: "none",
          lineStyle: { color: palette.amber, width: 2.0, type: "dashed" },
          itemStyle: { color: palette.amber },
          data: drawRecallSeries,
        },
      ],
    };
  }, [amberText, sortedTuning, bestWDraw, bestLabel, theme, palette, isExpert, skyText]);

  const holdoutRows = useMemo(() => {
    const oos = postProcessing.filter((r) => {
      const tag = `${r.dataset} ${r.protocol}`.toLowerCase();
      return tag.includes("holdout") || tag.includes("oos") || tag.includes("test");
    });
    return (oos.length > 0 ? oos : postProcessing).slice(0, 4);
  }, [postProcessing]);

  return (
    <div className="dash-card flex flex-col">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            {isExpert
              ? "Hậu xử lý Out-of-Sample: Lớp Hòa (w_draw) & Temperature Scaling (T*)"
              : "Chỉnh ngưỡng trận Hòa & Hiệu chuẩn xác suất"}
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? `Khớp tham số trên mùa Val (${valSeason || "Val"}) → kiểm chứng ngoài mẫu trên ${holdoutSeasons.join(", ") || "Holdout"}`
              : "Điều chỉnh trên tập phát triển → kiểm chứng ngoài mẫu độc lập"}
          </p>
        </div>
        {isExpert ? (
          <div className="flex items-center gap-1.5">
            <Badge tone="info" size="sm">
              w* = {bestWDraw.toFixed(2)}
            </Badge>
            <Badge tone="neutral" size="sm">
              T* = {optTemperature.toFixed(3)}
            </Badge>
          </div>
        ) : null}
      </div>

      <div className="dash-card-body flex-1 space-y-3.5">
        {option ? (
          <EChartBase
            option={option}
            height={225}
            ariaLabel={isExpert ? "Biểu đồ hiệu chỉnh trọng số lớp Hòa w_draw" : "Biểu đồ tối ưu nhận diện kết quả Hòa"}
          />
        ) : (
          <div className="h-[225px] grid place-items-center text-xs text-ink-muted">
            {isExpert ? "Chưa có dữ liệu tuning w_draw." : "Chưa có dữ liệu tối ưu kết quả Hòa."}
          </div>
        )}

        {holdoutRows.length > 0 ? (
          <div className="pt-2.5 border-t border-hairline space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="font-semibold uppercase tracking-wider">
                {isExpert
                  ? `Đối chiếu Holdout Out-of-Sample (${valSeason} → ${holdoutSeasons.join(", ") || "Holdout"})`
                  : `Đối chiếu kiểm định ngoài mẫu (${valSeason} → ${holdoutSeasons.join(", ") || "Ngoài mẫu"})`}
              </span>
              <span>
                {isExpert
                  ? "Baseline vs w_draw* vs T*"
                  : "Mốc gốc vs Điều chỉnh Hòa vs Hiệu chuẩn độ tự tin"}
              </span>
            </div>
            <div
              className={`grid grid-cols-1 gap-2 ${
                holdoutRows.length >= 4 ? "sm:grid-cols-2" : "sm:grid-cols-3"
              }`}
            >
              {holdoutRows.map((row) => {
                const vLower = row.verdict.toLowerCase();
                const shortBadge = vLower.includes("macro-f1")
                  ? isExpert
                    ? "Cải thiện F1"
                    : "Cải thiện cân bằng"
                  : vLower.includes("log loss")
                    ? isExpert
                      ? "Cải thiện LL"
                      : "Cải thiện xác suất"
                    : vLower.includes("tổng quát")
                      ? "Đạt kiểm chứng"
                      : "Mốc gốc";
                const configLabel = formatPostProcessConfig(row.config, isExpert);
                return (
                  <div
                    key={`${row.protocol}-${row.dataset}-${row.config}`}
                    className="rounded-lg border border-hairline bg-subtle/60 px-3 py-2 space-y-1.5 min-w-0"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="text-xs font-semibold text-ink leading-snug"
                        title={configLabel}
                      >
                        {configLabel}
                      </span>
                      <Badge tone={verdictTone(row.verdict)} size="sm">
                        {shortBadge}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-xs text-ink-muted tabular-nums">
                      <span>
                        {isExpert ? "LL" : "Sai số xác suất"}:{" "}
                        <strong className="text-ink">{row.log_loss.toFixed(4)}</strong>
                      </span>
                      <span>
                        {isExpert ? "Acc" : "Đúng"}:{" "}
                        <strong className="text-ink">{toPct(row.accuracy).toFixed(1)}%</strong>
                      </span>
                      <span>
                        {isExpert ? "F1" : "Cân bằng"}:{" "}
                        <strong className="text-ink">{toPct(row.macro_f1).toFixed(1)}%</strong>
                      </span>
                      <span>
                        {isExpert ? "Rec D" : "Bắt đúng Hòa"}:{" "}
                        <strong className="text-ink">{toPct(row.draw_recall).toFixed(1)}%</strong>
                      </span>
                    </div>
                    {row.verdict ? (
                      <p className="text-xs text-ink-muted leading-snug line-clamp-2" title={row.verdict}>
                        {sanitizeAudienceText(row.verdict, isExpert)}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
