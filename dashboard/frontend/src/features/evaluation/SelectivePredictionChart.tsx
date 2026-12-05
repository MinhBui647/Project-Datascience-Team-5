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
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { UncertaintyRow } from "@/types/forecast";

type CoverageMode = "oos" | "insample";

function toPct(v: number): number {
  return v <= 1 ? v * 100 : v;
}

export function SelectivePredictionChart({
  uncertaintyOos,
  uncertaintyInsample,
  holdoutSeasons,
  theme,
  audienceMode,
}: {
  uncertaintyOos: UncertaintyRow[];
  uncertaintyInsample: UncertaintyRow[];
  holdoutSeasons: string[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [mode, setMode] = useState<CoverageMode>("oos");

  const activeRows = useMemo(() => {
    const raw =
      mode === "oos"
        ? uncertaintyOos.length > 0
          ? uncertaintyOos
          : uncertaintyInsample
        : uncertaintyInsample.length > 0
          ? uncertaintyInsample
          : uncertaintyOos;
    return [...raw].sort((a, b) => b.target_coverage - a.target_coverage);
  }, [mode, uncertaintyOos, uncertaintyInsample]);

  const option = useMemo<EChartsOption | null>(() => {
    if (activeRows.length === 0) return null;

    const accValues = activeRows.map((r) => Number(toPct(r.accuracy).toFixed(2)));
    const llValues = activeRows.map((r) => Number(r.log_loss.toFixed(4)));

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? -1;
          const row = activeRows[idx];
          if (!row) return "";

          const accPct = toPct(row.accuracy).toFixed(1);
          const accCi =
            row.acc_ci_low !== null && row.acc_ci_high !== null
              ? ` <span style="opacity:0.75">[${toPct(row.acc_ci_low).toFixed(1)}% – ${toPct(row.acc_ci_high).toFixed(1)}%]</span>`
              : "";
          const llCi =
            row.ll_ci_low !== null && row.ll_ci_high !== null
              ? ` <span style="opacity:0.75">[${row.ll_ci_low.toFixed(4)} – ${row.ll_ci_high.toFixed(4)}]</span>`
              : "";
          const tauLine =
            isExpert && row.tau !== null
              ? `<div>Ngưỡng độ tin cậy τ: <b>${escapeHtml(row.tau.toFixed(3))}</b></div>`
              : "";

          return [
            `<div style="font-weight:600;margin-bottom:4px">Coverage mục tiêu ${escapeHtml(row.target_coverage)}% (thực tế ${escapeHtml(row.actual_coverage_pct.toFixed(1))}%)</div>`,
            `<div>Số trận dự báo: <b>${escapeHtml(row.n_predicted)}</b> · Bỏ qua: <b>${escapeHtml(row.n_abstained)}</b></div>`,
            tauLine,
            `<div style="margin-top:4px;color:${palette.emerald}">Accuracy: <b>${escapeHtml(accPct)}%</b>${accCi}</div>`,
            `<div style="color:${palette.violet}">Log Loss: <b>${escapeHtml(row.log_loss.toFixed(4))}</b>${llCi}</div>`,
          ]
            .filter(Boolean)
            .join("");
        },
      },
      legend: {
        top: 0,
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 11 },
      },
      grid: { top: 48, left: 52, right: 54, bottom: 38 },
      xAxis: {
        type: "category",
        data: activeRows.map((r) => `${r.target_coverage}%`),
        name: "Tỷ lệ phủ (Coverage)",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: palette.textMuted, fontSize: 10.5 },
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 11,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: [
        {
          type: "value",
          name: "Accuracy (%)",
          nameTextStyle: { color: palette.emerald, fontSize: 10.5 },
          scale: true,
          axisLabel: {
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 10.5,
            formatter: (v: number) => `${v.toFixed(0)}%`,
          },
          splitLine: { lineStyle: { color: palette.hairline } },
        },
        {
          type: "value",
          name: "Log Loss",
          nameTextStyle: { color: palette.violet, fontSize: 10.5 },
          scale: true,
          axisLabel: {
            color: palette.textMuted,
            fontFamily: CHART_FONT_MONO,
            fontSize: 10.5,
            formatter: (v: number) => v.toFixed(2),
          },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: isExpert ? "Accuracy (%)" : "Tỷ lệ đoán đúng (%)",
          type: "bar",
          yAxisIndex: 0,
          barMaxWidth: 34,
          itemStyle: {
            color: palette.emerald,
            borderRadius: [4, 4, 0, 0],
            opacity: 0.88,
          },
          label: {
            show: true,
            position: "top",
            fontFamily: CHART_FONT_MONO,
            fontSize: 10,
            color: palette.textSecondary,
            formatter: (p: unknown) => {
              const v = (p as { value?: number }).value;
              return typeof v === "number" ? `${v.toFixed(1)}%` : "";
            },
          },
          data: accValues,
        },
        {
          name: "Log Loss",
          type: "line",
          yAxisIndex: 1,
          symbol: "circle",
          symbolSize: 7,
          lineStyle: { color: palette.violet, width: 2.3, type: "dashed" },
          itemStyle: { color: palette.violet },
          data: llValues,
        },
      ],
    };
  }, [activeRows, theme, palette, isExpert]);

  const fullRow = activeRows.find((r) => r.target_coverage === 100) ?? activeRows[0];
  const halfRow =
    activeRows.find((r) => r.target_coverage === 50) ??
    activeRows[activeRows.length - 1];
  const accLift =
    fullRow && halfRow ? toPct(halfRow.accuracy) - toPct(fullRow.accuracy) : null;

  return (
    <div className="dash-card flex flex-col">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            {isExpert
              ? "Selective Prediction (Coverage 100% → 50%)"
              : halfRow
                ? `Top-${halfRow.target_coverage}% tự tin: đúng ${toPct(halfRow.accuracy).toFixed(1).replace(".", ",")}%`
                : "Chọn lọc trận tự tin cao"}
          </h3>
          <p className="dash-card-subtitle">
            {mode === "oos"
              ? `Ngưỡng tin cậy τ hiệu chuẩn ngoài mẫu (${holdoutSeasons.join(", ") || "Holdout"})`
              : "Đánh giá trên toàn bộ tập Test theo mức phủ xác suất"}
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chế độ Selective Prediction"
          value={mode}
          onChange={setMode}
          options={[
            { value: "oos", label: "Out-of-Sample Holdout" },
            { value: "insample", label: "Toàn tập Test" },
          ]}
        />
      </div>

      <div className="dash-card-body flex-1">
        {option ? (
          <EChartBase
            option={option}
            height={285}
            ariaLabel="Biểu đồ Selective Prediction theo Coverage"
          />
        ) : (
          <div className="h-[285px] grid place-items-center text-xs text-ink-muted">
            Chưa có dữ liệu Selective Prediction.
          </div>
        )}
      </div>

      {fullRow && halfRow ? (
        <div className="dash-card-footer">
          <span>
            100% ({fullRow.n_predicted.toLocaleString("vi-VN")} trận):{" "}
            <strong className="font-mono text-ink">
              {toPct(fullRow.accuracy).toFixed(1)}%
            </strong>{" "}
            → Top 50% ({halfRow.n_predicted.toLocaleString("vi-VN")} trận):{" "}
            <strong className="font-mono text-positive-ink">
              {toPct(halfRow.accuracy).toFixed(1)}%
            </strong>
          </span>
          {accLift !== null ? (
            <Badge tone={accLift >= 0 ? "positive" : "warning"} size="sm">
              {accLift >= 0 ? "+" : ""}
              {accLift.toFixed(1)} pp Accuracy
            </Badge>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
