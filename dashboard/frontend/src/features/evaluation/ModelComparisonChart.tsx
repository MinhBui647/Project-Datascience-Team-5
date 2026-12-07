"use client";

import { useMemo, useState } from "react";
import type { EChartsOption, TooltipComponentOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  getLabPalette,
  getLabTooltipStyle,
  getSmartTooltipPosition,
} from "@/components/charts/chartTheme";
import { formatMetricLabel } from "@/lib/formatters";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { TestMetricRow } from "@/types/forecast";

type MetricKey = "log_loss" | "rps" | "brier" | "accuracy";

const MODEL_VI: Record<string, string> = {
  "M4 Dixon-Coles": "Dixon–Coles (Tỷ số)",
  "M7 Blend": "Kết hợp cân bằng",
  "M3 LR 6 + lam_diff": "Mô hình chính (M3)",
  "M2 LR 6 cols": "Mô hình cơ sở (6 chỉ số)",
  "M0 Frequency": "Đoán theo tần suất cũ",
};

function isMarketReference(modelName: string): boolean {
  const lower = modelName.toLowerCase();
  return lower.includes("bookmaker") || lower.includes("odds");
}

export function ModelComparisonChart({
  rows,
  nTest,
  theme,
  audienceMode,
}: {
  rows: TestMetricRow[];
  nTest: number;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [metric, setMetric] = useState<MetricKey>("log_loss");

  const bookmakerRow = useMemo(
    () => rows.find((r) => isMarketReference(r.model)),
    [rows],
  );

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) =>
      metric === "accuracy" ? a[metric] - b[metric] : b[metric] - a[metric],
    );
    return copy;
  }, [rows, metric]);

  const option = useMemo<EChartsOption>(() => {
    const isPct = metric === "accuracy";
    const seriesLabel = isExpert
      ? formatMetricLabel(metric, true)
      : metric === "accuracy"
        ? "Tỷ lệ đoán đúng"
        : metric === "rps"
          ? "Sai số xếp hạng xác suất"
          : metric === "brier"
            ? "Sai số bình phương xác suất"
            : "Độ chính xác xác suất";
    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        position: getSmartTooltipPosition(16) as unknown as NonNullable<TooltipComponentOption["position"]>,
        valueFormatter: (val) => {
          const numVal = Array.isArray(val) ? Number(val[0]) : Number(val);
          return isPct ? `${(numVal * 100).toFixed(1)}%` : numVal.toFixed(4);
        },
      },
      grid: { top: 20, left: 16, right: 68, bottom: 26, containLabel: true },
      xAxis: {
        type: "value",
        scale: true,
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
          formatter: (v: number) => (isPct ? `${(v * 100).toFixed(0)}%` : v.toFixed(2)),
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: sorted.map((r) => {
          if (isMarketReference(r.model)) {
            return "Tỷ lệ tham chiếu thị trường";
          }
          return isExpert ? r.model : (MODEL_VI[r.model] ?? r.model);
        }),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textSecondary, fontSize: 12 },
      },
      series: [
        {
          name: seriesLabel,
          type: "bar",
          barMaxWidth: 22,
          data: sorted.map((r) => {
            const isRef = isMarketReference(r.model);
            const isMain = !isRef && r.model.includes("M3");
            const isTop = !isRef && r.model.includes("M4");
            if (isRef) {
              return {
                value: r[metric],
                itemStyle: {
                  color:
                    theme === "dark"
                      ? "rgba(148, 163, 184, 0.2)"
                      : "rgba(100, 116, 139, 0.16)",
                  borderColor: palette.textMuted,
                  borderWidth: 1.5,
                  borderType: "dashed" as const,
                  borderRadius: [0, 5, 5, 0],
                },
              };
            }
            const color = isMain
              ? palette.emerald
              : isTop
                ? palette.violet
                : palette.neutral;
            return {
              value: r[metric],
              itemStyle: { color, borderRadius: [0, 5, 5, 0] },
            };
          }),
          label: {
            show: true,
            position: "right",
            distance: 8,
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            color: palette.textPrimary,
            formatter: (params: unknown) => {
              const p = params as { value?: number };
              const v = p.value ?? 0;
              return isPct ? `${(v * 100).toFixed(1)}%` : v.toFixed(4);
            },
          },
        },
      ],
    };
  }, [sorted, metric, theme, palette, isExpert]);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? `Hiệu năng M0–M7 & Tỷ lệ tham chiếu thị trường (${nTest.toLocaleString("vi-VN")} trận)`
                : `So sánh mô hình (${nTest.toLocaleString("vi-VN")} trận)`}
            </span>
            <TermHelp term="log_loss" />
          </h3>
          <p className="dash-card-subtitle max-w-[68ch]">
            {metric === "accuracy"
              ? `Tỷ lệ đoán đúng kết quả cuối cùng (cao hơn tốt hơn)${
                  bookmakerRow
                    ? ` · Tỷ lệ tham chiếu thị trường đạt ${(bookmakerRow.accuracy * 100).toFixed(1).replace(".", ",")}%`
                    : ""
                }`
              : `Đo sai số xác suất trên ${nTest.toLocaleString("vi-VN")} trận thực tế (thấp hơn = chính xác hơn)${
                  bookmakerRow
                    ? metric === "log_loss"
                      ? ` · Tỷ lệ tham chiếu thị trường đạt ${isExpert ? "LL " : ""}${bookmakerRow.log_loss.toFixed(4).replace(".", ",")} — thấp hơn các mô hình thuần bóng đá`
                      : ` · Tỷ lệ tham chiếu thị trường đạt ${bookmakerRow[metric].toFixed(4).replace(".", ",")}`
                    : ""
                }`}
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chỉ số đánh giá mô hình"
          value={metric}
          onChange={setMetric}
          options={
            isExpert
              ? [
                  { value: "log_loss", label: "Log Loss (↓)" },
                  { value: "rps", label: "RPS (↓)" },
                  { value: "brier", label: "Brier (↓)" },
                  { value: "accuracy", label: "Accuracy (↑)" },
                ]
              : [
                  { value: "log_loss", label: "Độ chuẩn xác (↓)" },
                  { value: "accuracy", label: "Tỷ lệ trúng (↑)" },
                  { value: "rps", label: "Sai số xếp hạng (↓)" },
                ]
          }
        />
      </div>
      <div className="dash-card-body">
        <EChartBase
          option={option}
          height={295}
          ariaLabel="So sánh các mô hình trên tập Test"
        />
      </div>
    </div>
  );
}
