"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { LinkEvalRow } from "@/types/forecast";

type Verdict = "better" | "worse" | "unclear";

/** Log loss: lower is better, so a CI entirely below 0 means the configuration helps. */
function verdictOf(row: LinkEvalRow): Verdict {
  if (row.hi < 0) return "better";
  if (row.lo > 0) return "worse";
  return "unclear";
}

const VERDICT_TEXT: Record<Verdict, string> = {
  better: "Tốt hơn mốc",
  worse: "Kém hơn mốc",
  unclear: "Không khác biệt rõ",
};

const MODEL_TEXT: Record<string, string> = {
  hgb: "Gradient Boosting",
  logreg: "Logistic Regression",
};

/** Plain-language row names; the label in evaluation_summary.csv is kept for the expert view. */
function generalLabel(row: LinkEvalRow): string {
  const model = MODEL_TEXT[row.model] ?? row.model;
  if (row.kind === "graph") return `Thêm đặc trưng mạng lưới (${model})`;
  if (row.config.toLowerCase().includes("elo")) return `Chỉ dùng Elo (${model})`;
  if (row.config.includes("gr_")) return `Chỉ dùng đặc trưng mạng lưới (${model})`;
  return row.label;
}

export function H10EvaluationPanel({
  rows,
  nMatches,
  theme,
  audienceMode,
}: {
  rows: LinkEvalRow[];
  nMatches: number | null;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";

  // Main H10 test: graph features added to the 85-feature Gradient Boosting baseline
  const main = rows.find((r) => r.kind === "graph" && r.model === "hgb") ?? rows.find((r) => r.kind === "graph");
  const mainVerdict = main ? verdictOf(main) : null;

  const displayed = useMemo(() => [...rows].reverse(), [rows]);

  const option = useMemo<EChartsOption>(() => {
    const allX = displayed.flatMap((r) => [r.lo, r.hi, 0]);
    const rawMin = Math.min(...allX);
    const rawMax = Math.max(...allX);
    const span = Math.max(0.004, rawMax - rawMin);
    const color = (v: Verdict) =>
      v === "better" ? palette.emerald : v === "worse" ? palette.rose : palette.neutral;

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
          const r = displayed[p.dataIndex ?? 0];
          if (!r) return "";
          return `<div style="font-weight:600;margin-bottom:4px">${isExpert ? r.label : generalLabel(r)}</div>
                  <div>Log loss: <span style="font-family:${CHART_FONT_MONO}">${r.base_log_loss?.toFixed(4) ?? "?"} → ${r.log_loss.toFixed(4)}</span></div>
                  <div>Chênh lệch: <strong style="font-family:${CHART_FONT_MONO}">${r.delta >= 0 ? "+" : ""}${r.delta.toFixed(4)}</strong></div>
                  <div>KTC 95%: <span style="font-family:${CHART_FONT_MONO}">[${r.lo.toFixed(4)}, ${r.hi.toFixed(4)}]</span></div>
                  <div>Kết luận: <strong>${VERDICT_TEXT[verdictOf(r)]}</strong></div>`;
        },
      },
      grid: { top: 12, left: 12, right: 24, bottom: 52, containLabel: true },
      xAxis: {
        type: "value",
        min: Number((rawMin - span * 0.12).toFixed(4)),
        max: Number((rawMax + span * 0.12).toFixed(4)),
        name: isExpert
          ? "Δ log loss so với mốc 85 đặc trưng (âm = tốt hơn)"
          : "Thay đổi sai số (trái vạch 0 = tốt hơn)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 11,
          showMinLabel: false,
          showMaxLabel: false,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: displayed.map((r) => (isExpert ? r.label : generalLabel(r))),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textPrimary, fontSize: 11, width: 150, overflow: "break" },
      },
      series: [
        {
          type: "custom",
          renderItem: (_params, api) => {
            const yIdx = api.value(1) as number;
            const mean = api.coord([api.value(0) as number, yIdx]) as [number, number];
            const low = api.coord([api.value(2) as number, yIdx]) as [number, number];
            const high = api.coord([api.value(3) as number, yIdx]) as [number, number];
            const stroke = api.visual("color") as string;
            return {
              type: "group",
              children: [
                {
                  type: "line",
                  shape: { x1: low[0], y1: low[1], x2: high[0], y2: high[1] },
                  style: { stroke, lineWidth: 2.2 },
                },
                {
                  type: "line",
                  shape: { x1: low[0], y1: low[1] - 5, x2: low[0], y2: low[1] + 5 },
                  style: { stroke, lineWidth: 1.6 },
                },
                {
                  type: "line",
                  shape: { x1: high[0], y1: high[1] - 5, x2: high[0], y2: high[1] + 5 },
                  style: { stroke, lineWidth: 1.6 },
                },
                {
                  type: "circle",
                  shape: { cx: mean[0], cy: mean[1], r: 5 },
                  style: { fill: stroke },
                },
              ],
            };
          },
          encode: { x: [0, 2, 3], y: 1 },
          data: displayed.map((r, idx) => ({
            value: [r.delta, idx, r.lo, r.hi],
            itemStyle: { color: color(verdictOf(r)) },
          })),
          markLine: {
            silent: true,
            symbol: "none",
            label: { show: false },
            lineStyle: { color: palette.textMuted, type: "dashed" },
            data: [{ xAxis: 0 }],
          },
        },
      ],
    };
  }, [displayed, palette, theme, isExpert]);

  if (rows.length === 0) return null;

  const evalScope = `Kiểm thử lần lượt từng mùa 2010/11 – nay, mỗi mùa chỉ học từ các mùa trước${
    nMatches ? ` (${nMatches.toLocaleString("vi-VN")} trận)` : ""
  }`;

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? "Kiểm định H10: đặc trưng đồ thị có bổ sung cho 85 đặc trưng không?"
                : "Thêm đặc trưng mạng lưới có giúp dự đoán tốt hơn không?"}
            </span>
            <TermHelp term="log_loss" />
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? `${evalScope}; KTC 95% bằng bootstrap theo cặp trận`
              : evalScope}
          </p>
        </div>
        {main && mainVerdict ? (
          <Badge tone={mainVerdict === "better" ? "positive" : "neutral"} size="sm">
            {mainVerdict === "better" ? "Có cải thiện" : "Không cải thiện"}
          </Badge>
        ) : null}
      </div>

      <div className="dash-card-body space-y-4">
        {main ? (
          <p className="text-sm text-ink-secondary leading-relaxed">
            {isExpert ? (
              <>
                Gradient Boosting trên 85 đặc trưng: log loss{" "}
                <span className="font-mono text-ink">{main.base_log_loss?.toFixed(4)}</span> →{" "}
                <span className="font-mono text-ink">{main.log_loss.toFixed(4)}</span> khi thêm 5 đặc trưng
                đồ thị, KTC 95% của chênh lệch{" "}
                <span className="font-mono text-ink">
                  [{main.lo.toFixed(4)}, {main.hi.toFixed(4)}]
                </span>{" "}
                {mainVerdict === "unclear" ? "chứa 0" : mainVerdict === "worse" ? "nằm hẳn bên phải 0" : "nằm hẳn bên trái 0"}
                . H10 không được ủng hộ: khi mô hình đã có Elo và phong độ, đặc trưng đồ thị không cải thiện thêm rõ
                rệt, vì cả hai cùng đo sức mạnh từ kết quả các trận (xem phần so sánh với Elo ở trên).
              </>
            ) : (
              <>
                Khi thêm đặc trưng mạng lưới vào mô hình gốc, sai số gần như không đổi (thay đổi{" "}
                <span className="font-mono text-ink">
                  {main.delta >= 0 ? "+" : ""}
                  {main.delta.toFixed(4)}
                </span>
)
                {mainVerdict === "unclear"
                  ? " và khoảng tin cậy vẫn trùm qua vạch 0"
                  : mainVerdict === "worse"
                    ? ", thậm chí hơi kém đi"
                    : ""}
                . Khi đã có Elo trong mô hình, mạng lưới không bổ sung thêm được bao nhiêu, vì cả hai cùng đo sức mạnh
                của các đội từ kết quả các trận đã đá.
              </>
            )}
          </p>
        ) : null}

        <EChartBase
          option={option}
          height={Math.max(180, 56 * displayed.length + 70)}
          ariaLabel="Khoảng tin cậy 95% của chênh lệch log loss khi thêm đặc trưng đồ thị"
        />

        {isExpert ? (
          <div className="overflow-x-auto border-t border-hairline pt-3">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-ink-muted text-[11px] border-b border-hairline">
                  <th className="py-1.5 text-left">Cấu hình</th>
                  <th className="py-1.5 text-right">Mốc (85 đặc trưng)</th>
                  <th className="py-1.5 text-right">Log loss</th>
                  <th className="py-1.5 text-right">Δ</th>
                  <th className="py-1.5 text-right">KTC 95%</th>
                  <th className="py-1.5 text-right">Kết luận</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const v = verdictOf(r);
                  return (
                    <tr key={`${r.model}-${r.config}`} className="border-b border-hairline/50">
                      <td className="py-2 text-ink-secondary">{r.label}</td>
                      <td className="py-2 text-right font-mono text-ink-muted">
                        {r.base_log_loss?.toFixed(4) ?? "–"}
                      </td>
                      <td className="py-2 text-right font-mono text-ink">{r.log_loss.toFixed(4)}</td>
                      <td className="py-2 text-right font-mono text-ink">
                        {r.delta >= 0 ? "+" : ""}
                        {r.delta.toFixed(4)}
                      </td>
                      <td className="py-2 text-right font-mono text-ink-muted">
                        [{r.lo.toFixed(4)}, {r.hi.toFixed(4)}]
                      </td>
                      <td className="py-2 text-right">
                        <Badge size="sm" tone={v === "better" ? "positive" : "neutral"}>
                          {VERDICT_TEXT[v]}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
}
