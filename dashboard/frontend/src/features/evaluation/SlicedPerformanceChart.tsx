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
import { sanitizeAudienceText } from "@/lib/formatters";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { SlicedEvalRow } from "@/types/forecast";

type SliceDim = "phase" | "tier";

function formatSliceNote(note: string | undefined, isExpert: boolean): string {
  if (!note) return "";
  if (isExpert) return note;
  return sanitizeAudienceText(note, false)
    .replace(/Log Loss cao nhất/gi, "sai số xác suất cao nhất")
    .replace(/\bAcc\s*=/gi, "tỷ lệ đoán đúng =")
    .replace(/\bAcc\b/gi, "tỷ lệ đoán đúng");
}

function toPct(v: number): number {
  return v <= 1 ? v * 100 : v;
}

export function SlicedPerformanceChart({
  slicedByPhase,
  slicedByTier,
  theme,
  audienceMode,
}: {
  slicedByPhase: SlicedEvalRow[];
  slicedByTier: SlicedEvalRow[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [dim, setDim] = useState<SliceDim>("phase");

  const rows = useMemo(() => {
    if (dim === "phase") {
      return slicedByPhase.length > 0 ? slicedByPhase : slicedByTier;
    }
    return slicedByTier.length > 0 ? slicedByTier : slicedByPhase;
  }, [dim, slicedByPhase, slicedByTier]);

  const option = useMemo<EChartsOption | null>(() => {
    if (rows.length === 0) return null;

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? -1;
          const row = rows[idx];
          if (!row) return "";
          return [
            `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(row.label)} <span style="opacity:0.7">(${escapeHtml(row.n)} trận)</span></div>`,
            `<div style="color:${palette.emeraldText}">${isExpert ? "Accuracy" : "Tỷ lệ đoán đúng"}: <b>${escapeHtml(toPct(row.accuracy).toFixed(1))}%</b></div>`,
            `<div style="color:${palette.violetText}">${isExpert ? `Log Loss: <b>${escapeHtml(row.log_loss.toFixed(4))}</b> · RPS: <b>${escapeHtml(row.rps.toFixed(4))}</b>` : `Sai số xác suất: <b>${escapeHtml(row.log_loss.toFixed(4))}</b>`}</div>`,
            row.note
              ? `<div style="margin-top:5px;font-size:12px;opacity:0.85">${escapeHtml(formatSliceNote(row.note, isExpert))}</div>`
              : "",
          ]
            .filter(Boolean)
            .join("");
        },
      },
      legend: {
        top: 0,
        itemGap: 14,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 46, left: 54, right: 58, bottom: 28 },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.label),
        axisLabel: {
          color: palette.textSecondary,
          fontSize: 12,
          interval: 0,
        },
        axisLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: [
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
          splitLine: { lineStyle: { color: palette.hairline } },
        },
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
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: isExpert ? "Accuracy (%)" : "Tỷ lệ đoán đúng (%)",
          type: "bar",
          yAxisIndex: 0,
          barMaxWidth: 42,
          itemStyle: {
            color: palette.emerald,
            borderRadius: [4, 4, 0, 0],
            opacity: 0.88,
          },
          label: {
            show: true,
            position: "top",
            fontFamily: CHART_FONT_MONO,
            fontSize: 12,
            color: palette.textSecondary,
            formatter: (p: unknown) => {
              const v = (p as { value?: number }).value;
              return typeof v === "number" ? `${v.toFixed(1)}%` : "";
            },
          },
          data: rows.map((r) => Number(toPct(r.accuracy).toFixed(2))),
        },
        {
          name: isExpert ? "Log Loss" : "Sai số xác suất",
          type: "line",
          yAxisIndex: 1,
          symbol: "circle",
          symbolSize: 8,
          lineStyle: { color: palette.violet, width: 2.3 },
          itemStyle: { color: palette.violet },
          data: rows.map((r) => Number(r.log_loss.toFixed(4))),
        },
      ],
    };
  }, [rows, theme, palette, isExpert]);

  return (
    <div className="dash-card flex flex-col">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            {isExpert
              ? "Sliced Evaluation: Giai đoạn & Nhóm CLB"
              : "Độ chính xác theo giai đoạn & nhóm đội"}
          </h3>
          <p className="dash-card-subtitle">
            {dim === "phase"
              ? "Phân rã theo tiến trình mùa giải (đầu mùa ít dữ liệu vs cuối mùa ổn định)"
              : "Phân rã theo thứ hạng thực lực CLB (nhóm dẫn đầu, giữa bảng, trụ hạng)"}
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chiều phân rã hiệu năng"
          value={dim}
          onChange={setDim}
          options={[
            { value: "phase", label: "Giai đoạn mùa" },
            { value: "tier", label: "Nhóm đội bóng" },
          ]}
        />
      </div>

      <div className="dash-card-body flex-1 space-y-3.5">
        {option ? (
          <EChartBase
            option={option}
            height={210}
            ariaLabel="Biểu đồ Sliced Performance theo giai đoạn và nhóm đội"
          />
        ) : (
          <div className="h-[210px] grid place-items-center text-xs text-ink-muted">
            Chưa có dữ liệu Sliced Evaluation.
          </div>
        )}

        {rows.length > 0 ? (
          <div className="space-y-1.5 pt-2 border-t border-hairline">
            {rows.map((r) => (
              <div
                key={`${r.group}-${r.label}`}
                className="rounded-lg border border-hairline bg-subtle/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Badge tone="neutral" size="sm">
                    {r.label}
                  </Badge>
                  <span className="text-ink-secondary truncate" title={formatSliceNote(r.note, isExpert) || undefined}>
                    {r.note ? formatSliceNote(r.note, isExpert) : (isExpert ? `RPS ${r.rps.toFixed(4)}` : `Sai số xếp hạng ${r.rps.toFixed(4)}`)}
                  </span>
                </div>
                <div className="font-mono text-xs text-ink-muted shrink-0 tabular-nums">
                  {r.n} trận · {isExpert ? "Acc" : "Đúng"}{" "}
                  <span className="text-ink font-semibold">
                    {toPct(r.accuracy).toFixed(1)}%
                  </span>{" "}
                  · {isExpert ? "LL" : "Sai số"}{" "}
                  <span className="text-ink font-semibold">
                    {r.log_loss.toFixed(3)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
