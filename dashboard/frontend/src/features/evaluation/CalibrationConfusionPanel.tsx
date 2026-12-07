"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
  getReadableTextOnBg,
  interpolateHex,
} from "@/components/charts/chartTheme";

const CM_STOPS_DARK = ["#131C28", "#2B2250", "#5B21B6", "#A78BFA"] as const;
const CM_STOPS_LIGHT = ["#F1F5F9", "#DDD6FE", "#6D28D9", "#4C1D95"] as const;
import { Badge } from "@/components/ui/Badge";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { ClassMetricRow, ReliabilitySeries } from "@/types/forecast";

export function CalibrationConfusionPanel({
  reliability,
  confusionMatrix,
  confusionLabels,
  classMetrics,
  theme,
  audienceMode,
  mode = "both",
}: {
  reliability: ReliabilitySeries[];
  confusionMatrix: number[][];
  confusionLabels: string[];
  classMetrics: ClassMetricRow[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  mode?: "both" | "reliability-only" | "confusion-only";
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";

  const calibrationSummary = useMemo(() => {
    if (reliability.length === 0) return null;
    const avgEce = (
      (reliability.reduce((s, r) => s + r.ece, 0) / reliability.length) *
      100
    )
      .toFixed(1)
      .replace(".", ",");

    const homeSeries = reliability.find((r) => r.label === "H");
    const midBins = (homeSeries?.bins ?? []).filter(
      (b) => b.count > 0 && b.bin_center >= 0.5 && b.bin_center <= 0.7,
    );

    if (midBins.length === 0) {
      return `Sai lệch hiệu chuẩn TB ${avgEce}%.`;
    }

    const predPcts = midBins.map((b) => Math.round(b.bin_center * 100));
    const obsVals = midBins.map((b) => b.observed_freq * 100);
    const minBin = Math.min(...predPcts);
    const maxBin = Math.max(...predPcts);
    const minObs = Math.min(...obsVals).toFixed(1).replace(".", ",");
    const maxObs = Math.max(...obsVals).toFixed(1).replace(".", ",");
    const totalN = midBins.reduce((s, b) => s + b.count, 0);

    const binRange = minBin === maxBin ? `${minBin}%` : `${minBin}–${maxBin}%`;
    const obsRange = minObs === maxObs ? `${minObs}%` : `${minObs}–${maxObs}%`;

    return `Sai lệch hiệu chuẩn TB ${avgEce}%: ở mức dự báo ${binRange}, chủ nhà thắng thực tế ${obsRange} (trên ${totalN.toLocaleString("vi-VN")} trận).`;
  }, [reliability]);

  const relOption = useMemo<EChartsOption>(() => {
    const colorMap: Record<string, string> = {
      H: palette.emerald,
      D: palette.amber,
      A: palette.violet,
    };
    const nameMap: Record<string, string> = {
      H: "Chủ thắng",
      D: "Hòa",
      A: "Khách thắng",
    };

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { seriesName?: string; value?: [number, number] };
          if (!Array.isArray(p.value) || p.value.length < 2) return "";
          return `<div style="font-weight:600;margin-bottom:3px">${escapeHtml(p.seriesName ?? "")}</div><div>Xác suất dự đoán: <strong style="font-family:${CHART_FONT_MONO}">${(p.value[0] * 100).toFixed(1)}%</strong></div><div>Tần suất thực tế: <strong style="font-family:${CHART_FONT_MONO}">${(p.value[1] * 100).toFixed(1)}%</strong></div>`;
        },
      },
      legend: {
        top: 0,
        itemGap: 10,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      // Fixed: grid.top = 50 + yAxis.nameLocation = "middle" prevents legend collision!
      grid: { top: 52, left: 60, right: 20, bottom: 46 },
      xAxis: {
        type: "value",
        min: 0,
        max: 1,
        name: "Xác suất mô hình dự đoán",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 1,
        name: "Tần suất thực tế",
        nameLocation: "middle",
        nameGap: 42,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: { color: palette.textMuted, fontFamily: CHART_FONT_MONO, fontSize: 12 },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: "Chuẩn lý tưởng",
          type: "line",
          data: [
            [0, 0],
            [1, 1],
          ],
          symbol: "none",
          itemStyle: { color: palette.borderStrong },
          lineStyle: { type: "dashed", color: palette.borderStrong, width: 1.5 },
        },
        ...reliability.map((rel) => ({
          name: isExpert
            ? `Lớp ${rel.label} (ECE=${rel.ece.toFixed(3)})`
            : `${nameMap[rel.label] ?? rel.label} (sai lệch ${(rel.ece * 100).toFixed(1)}%)`,
          type: "line" as const,
          data: rel.bins.map((b) => [b.mean_pred, b.observed_freq]),
          symbol: "circle",
          symbolSize: 7,
          itemStyle: { color: colorMap[rel.label] ?? palette.emerald },
          lineStyle: { width: 2.2, color: colorMap[rel.label] ?? palette.emerald },
        })),
      ],
    };
  }, [reliability, theme, palette, isExpert]);

  const cmOption = useMemo<EChartsOption>(() => {
    let maxV = 1;
    const raw: Array<{ col: number; row: number; val: number }> = [];
    for (let r = 0; r < confusionMatrix.length; r++) {
      const row = confusionMatrix[r] ?? [];
      for (let c = 0; c < row.length; c++) {
        const val = row[c] ?? 0;
        if (val > maxV) maxV = val;
        raw.push({ col: c, row: r, val });
      }
    }

    const cmStops = theme === "dark" ? CM_STOPS_DARK : CM_STOPS_LIGHT;
    const data = raw.map(({ col, row, val }) => ({
      value: [col, row, val],
      label: {
        color: getReadableTextOnBg(interpolateHex(cmStops, val / maxV), theme),
      },
    }));

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        formatter: (params: unknown) => {
          const p = params as { value?: [number, number, number] };
          if (!p.value) return "";
          const [col, row, val] = p.value;
          return `Thực tế <strong>${escapeHtml(confusionLabels[row] ?? "")}</strong> · Mô hình chọn <strong>${escapeHtml(confusionLabels[col] ?? "")}</strong>: <strong style="font-family:${CHART_FONT_MONO}">${val}</strong> trận`;
        },
      },
      // Fixed: grid.left = 104 prevents clipping "Thực tế H/D/A" at 12px
      grid: { top: 18, left: 104, right: 16, bottom: 44 },
      xAxis: {
        type: "category",
        data: confusionLabels.map((l) => `Chọn ${l}`),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textSecondary, fontFamily: CHART_FONT_MONO, fontSize: 12 },
      },
      yAxis: {
        type: "category",
        data: confusionLabels.map((l) => `Thực tế ${l}`),
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textSecondary, fontFamily: CHART_FONT_MONO, fontSize: 12 },
      },
      visualMap: {
        min: 0,
        max: maxV,
        show: false,
        inRange: {
          color: [...cmStops],
        },
      },
      series: [
        {
          type: "heatmap",
          data,
          label: {
            show: true,
            fontFamily: CHART_FONT_MONO,
            fontSize: 14,
            fontWeight: 700,
          },
          itemStyle: {
            borderColor: palette.surface,
            borderWidth: 3,
            borderRadius: 6,
          },
        },
      ],
    };
  }, [confusionMatrix, confusionLabels, theme, palette]);

  const reliabilityCard = (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? "Độ tin cậy xác suất (Reliability & ECE)"
                : "Xác suất mô hình có đáng tin?"}
            </span>
            <TermHelp term="calibration" />
            {isExpert ? <TermHelp term="ece" /> : null}
          </h3>
          <p className="dash-card-subtitle">
            Đường thực tế càng sát nét đứt chéo, con số % mà mô hình đưa ra càng trung thực
          </p>
        </div>
      </div>
      <div className="dash-card-body">
        <EChartBase option={relOption} height={300} ariaLabel="Biểu đồ Reliability Diagram" />
        {calibrationSummary ? (
          <p className="mt-3 pt-3 border-t border-hairline text-xs text-ink-secondary">
            {calibrationSummary}
          </p>
        ) : null}
      </div>
    </div>
  );

  const confusionCard = (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            {isExpert
              ? "Ma trận nhầm lẫn & Precision/Recall/F1"
              : "Kết quả đoán nhiều nhất vs Thực tế"}
          </h3>
          <p className="dash-card-subtitle">
            Giải thích quan trọng: Kết quả Hòa hiếm khi có xác suất cao nhất trong 3 kịch bản ({isExpert ? "H/D/A" : "Chủ thắng / Hòa / Khách thắng"}) nên không nên chỉ nhìn nhãn đoán cứng
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        <EChartBase option={cmOption} height={215} ariaLabel="Ma trận nhầm lẫn kết quả trận đấu" />
        <div className="overflow-x-auto border-t border-hairline pt-3">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-ink-muted text-xs border-b border-hairline">
                <th className="py-1.5 text-left">Kết quả</th>
                <th className="py-1.5 text-right">Số trận</th>
                <th className="py-1.5 text-right">
                  {isExpert ? "Precision" : "Độ trúng khi chọn"}
                </th>
                <th className="py-1.5 text-right">
                  {isExpert ? "Recall" : "Độ phủ thực tế"}
                </th>
                {isExpert ? <th className="py-1.5 text-right">F1</th> : null}
              </tr>
            </thead>
            <tbody>
              {classMetrics.map((c) => (
                <tr key={c.label} className="border-b border-hairline/50">
                  <td className="py-1.5 font-medium text-ink">
                    <Badge
                      size="sm"
                      tone={
                        c.label === "H"
                          ? "positive"
                          : c.label === "D"
                            ? "warning"
                            : "info"
                      }
                    >
                      {c.name}
                    </Badge>
                  </td>
                  <td className="py-1.5 text-right font-mono text-ink-secondary">{c.support}</td>
                  <td className="py-1.5 text-right font-mono text-ink">
                    {(c.precision * 100).toFixed(1)}%
                  </td>
                  <td className="py-1.5 text-right font-mono text-ink">
                    {(c.recall * 100).toFixed(1)}%
                  </td>
                  {isExpert ? (
                    <td className="py-1.5 text-right font-mono font-bold text-ink">
                      {(c.f1 * 100).toFixed(1)}%
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  if (mode === "reliability-only") return reliabilityCard;
  if (mode === "confusion-only") return confusionCard;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      {reliabilityCard}
      {confusionCard}
    </div>
  );
}
