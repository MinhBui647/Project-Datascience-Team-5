"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EChartsOption } from "echarts";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { sanitizeAudienceText } from "@/lib/formatters";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { HypothesisRow } from "@/types/forecast";

const H_LABEL_VI: Record<string, string> = {
  H1: "H1 · Sức mạnh Elo vượt tần suất lịch sử",
  H2: "H2 · Phong độ 5 trận bổ sung ngoài Elo",
  H3: "H3 · Chất lượng cơ hội (xG) bổ sung bàn thắng",
  H4: "H4 · Lịch sử đối đầu trực tiếp (H2H)",
  H5: "H5 · Lợi thế sân nhà trượt (380 trận)",
  H6: "H6 · Phong độ tách riêng sân nhà / sân khách",
  H7: "H7 · Số ngày nghỉ & đội mới lên hạng",
  H8: "H8 · Chỉ số lối chơi chi tiết (kiểm soát, cơ hội lớn)",
  H10: "H10 · Đặc trưng mạng lưới đối đầu (đồ thị 46 CLB)",
};

export function HypothesisForestChart({
  hypotheses,
  theme,
  audienceMode,
}: {
  hypotheses: HypothesisRow[];
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [zoomMode, setZoomMode] = useState<"h2_h10" | "all">("h2_h10");
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  useEffect(() => {
    const check = () => {
      const w = cardRef.current?.clientWidth ?? (typeof window !== "undefined" ? window.innerWidth : 1024);
      setIsNarrow(w < 520);
    };
    check();
    const el = cardRef.current;
    if (!el || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", check);
      return () => window.removeEventListener("resize", check);
    }
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleHypotheses = useMemo(
    () =>
      hypotheses.filter(
        (h) =>
          h.H !== "H9" &&
          !h.verdict.toLowerCase().includes("bookmaker") &&
          !h.hypothesis.toLowerCase().includes("bookmaker") &&
          !h.hypothesis.toLowerCase().includes("odds"),
      ),
    [hypotheses],
  );

  const h1Row = useMemo(
    () => visibleHypotheses.find((h) => h.H === "H1"),
    [visibleHypotheses],
  );

  const displayed = useMemo(() => {
    const base =
      zoomMode === "h2_h10"
        ? visibleHypotheses.filter((h) => h.H !== "H1")
        : visibleHypotheses;
    return [...base].reverse();
  }, [visibleHypotheses, zoomMode]);

  const option = useMemo<EChartsOption>(() => {
    const cats = displayed.map((h) => h.H);
    const allX = displayed.flatMap((h) => [h.delta, h.ci_low, h.ci_high]);
    const rawMin = allX.length ? Math.min(...allX, 0) : -0.01;
    const rawMax = allX.length ? Math.max(...allX, 0) : 0.01;
    const span = Math.max(0.005, rawMax - rawMin);
    const defaultMin = Number((rawMin - span * 0.12).toFixed(4));
    const defaultMax = Number((rawMax + span * 0.1).toFixed(4));
    const absMax = Math.max(Math.abs(rawMin), Math.abs(rawMax));
    const narrowSym = zoomMode === "h2_h10" && absMax <= 0.0068
      ? 0.006
      : Number(Math.max(absMax, 0.006).toFixed(3));
    const xMin = isNarrow ? -narrowSym : defaultMin;
    const xMax = isNarrow ? narrowSym : defaultMax;

    const data = displayed.map((h, idx) => {
      const color = h.verdict === "USEFUL" ? palette.emerald : palette.neutral;
      return {
        value: [h.delta, idx, h.ci_low, h.ci_high],
        itemStyle: { color },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
          const h = displayed[p.dataIndex ?? 0];
          if (!h) return "";
          const verdictText = h.verdict === "USEFUL" ? "Có ích" : "Không giúp thêm";
          return `<div style="font-weight:600;margin-bottom:4px">${H_LABEL_VI[h.H] ?? h.H}</div>
                  <div>Mức cải thiện sai số: <strong style="font-family:${CHART_FONT_MONO}">${h.delta >= 0 ? "+" : ""}${h.delta.toFixed(4)}</strong></div>
                  <div>Khoảng tin cậy 95%: <span style="font-family:${CHART_FONT_MONO}">[${h.ci_low.toFixed(4)}, ${h.ci_high.toFixed(4)}]</span></div>
                  <div>Kết luận: <strong>${verdictText}</strong></div>`;
        },
      },
      // Fixed: explicit xMin/xMax from ci_low/ci_high ensures whiskers never touch Y-axis labels
      grid: { top: 18, left: isNarrow ? 56 : 60, right: isNarrow ? 20 : 24, bottom: 54 },
      xAxis: {
        type: "value",
        min: xMin,
        max: xMax,
        ...(isNarrow ? { interval: narrowSym } : {}),
        name: isExpert
          ? isNarrow
            ? "Δ Log Loss (âm = cải thiện)"
            : "Δ Log Loss (giá trị âm = cải thiện mô hình)"
          : isNarrow
            ? "Mức giảm sai số (trái 0 = hữu ích)"
            : "Mức giảm sai số (bên trái vạch 0 = yếu tố thực sự hữu ích)",
        nameLocation: "middle",
        nameGap: 32,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
          ...(isNarrow
            ? {
                formatter: (v: number) =>
                  Math.abs(v) < 1e-6 ? "0" : `${v > 0 ? "+" : ""}${v.toFixed(3)}`,
              }
            : {}),
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textPrimary, fontFamily: CHART_FONT_MONO, fontWeight: 600, fontSize: 12 },
      },
      series: [
        {
          type: "custom",
          renderItem: (_params, api) => {
            const yIdx = api.value(1) as number;
            const mean = api.coord([api.value(0) as number, yIdx]);
            const low = api.coord([api.value(2) as number, yIdx]);
            const high = api.coord([api.value(3) as number, yIdx]);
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
                  type: "circle",
                  shape: { cx: mean[0], cy: mean[1], r: 5 },
                  style: { fill: stroke },
                },
              ],
            };
          },
          data,
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: palette.borderStrong, type: "dashed", width: 1.5 },
            label: { show: false },
            data: [{ xAxis: 0 }],
          },
        },
      ],
    };
  }, [displayed, theme, palette, isExpert, isNarrow, zoomMode]);

  return (
    <div ref={cardRef} className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">
            {isExpert
              ? "Kiểm định 9 giả thuyết (H1–H8 & H10)"
              : "Chỉ Elo, Phong độ, xG giảm sai số"}
          </h3>
          <p className="dash-card-subtitle">
            Chỉ những yếu tố nằm hẳn bên trái vạch 0 (H1, H2, H3) mới thực sự giúp giảm sai số dự đoán
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chế độ thu phóng biểu đồ giả thuyết"
          value={zoomMode}
          onChange={setZoomMode}
          options={[
            { value: "h2_h10", label: "Thu phóng H2–H8 & H10" },
            { value: "all", label: "Toàn bộ 9 giả thuyết" },
          ]}
        />
      </div>

      <div className="dash-card-body space-y-4">
        {zoomMode === "h2_h10" && h1Row ? (
          <div className="rounded-lg border border-positive-border bg-positive-bg/50 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-ink">
              <strong>H1 (Sức mạnh Elo):</strong> Yếu tố mạnh nhất, giúp giảm sai số tới{" "}
              <span className="font-mono font-bold text-positive-ink">
                {h1Row.delta.toFixed(4)}
              </span>{" "}
              (nên được tách riêng để nhìn rõ H2–H8 &amp; H10 bên dưới).
            </span>
            <Badge tone="positive" size="sm">Ủng hộ rất mạnh</Badge>
          </div>
        ) : null}

        <EChartBase option={option} height={310} ariaLabel="Forest plot kiểm định 9 giả thuyết bóng đá" />

        <div className="border-t border-hairline pt-3 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-ink-muted text-xs border-b border-hairline">
                <th className="py-1.5 text-left">Mã</th>
                <th className="py-1.5 text-left">Yếu tố kiểm định</th>
                <th className="py-1.5 text-right">{isExpert ? "Δ Log Loss" : "Chênh lệch"}</th>
                {isExpert ? <th className="py-1.5 text-right">CI 95%</th> : null}
                <th className="py-1.5 text-right">Kết luận</th>
              </tr>
            </thead>
            <tbody>
              {visibleHypotheses.map((h) => (
                <tr key={h.H} className="border-b border-hairline/50">
                  <td className="py-1.5 text-left font-bold text-ink">{h.H}</td>
                  <td className="py-1.5 text-ink-secondary">
                    {H_LABEL_VI[h.H] ?? sanitizeAudienceText(h.hypothesis, isExpert)}
                  </td>
                  <td className="py-1.5 text-right font-mono tabular-nums text-ink">
                    {h.delta >= 0 ? `+${h.delta.toFixed(4)}` : h.delta.toFixed(4)}
                  </td>
                  {isExpert ? (
                    <td className="py-1.5 text-right font-mono tabular-nums text-ink-muted">
                      [{h.ci_low.toFixed(4)}, {h.ci_high.toFixed(4)}]
                    </td>
                  ) : null}
                  <td className="py-1.5 text-right">
                    <Badge
                      size="sm"
                      tone={h.verdict === "USEFUL" ? "positive" : "neutral"}
                    >
                      {h.verdict === "USEFUL" ? "Có ích" : "Không giúp thêm"}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
