"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { Lock, ShieldAlert, TrendingUp } from "lucide-react";
import { EChartBase } from "@/components/charts/EChartBase";
import {
  CHART_FONT_MONO,
  escapeHtml,
  getLabPalette,
  getLabTooltipStyle,
} from "@/components/charts/chartTheme";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { cn } from "@/lib/cn";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type {
  InfluenceTestItem,
  PsiDriftItem,
  ReadinessEvidenceResponse,
  StrengthTestItem,
  StyleAxisItem,
} from "@/types/readiness";

const FEATURE_STATUS_META: Record<
  string,
  { expertLabel: string; generalLabel: string; tone: BadgeTone }
> = {
  approved: {
    expertLabel: "Đạt chuẩn (approved)",
    generalLabel: "Đạt chuẩn",
    tone: "positive",
  },
  conditional: {
    expertLabel: "Có điều kiện (conditional)",
    generalLabel: "Dùng kèm lưu ý",
    tone: "warning",
  },
  rejected: {
    expertLabel: "Loại bỏ (rejected)",
    generalLabel: "Đã loại bỏ",
    tone: "neutral",
  },
};

function formatSigned(val: number, digits = 4): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(digits)}`;
}

function formatPValue(val: number | null): string {
  if (val === null) return "—";
  if (val < 0.0001) return "< 0.0001";
  return val.toFixed(4);
}

function getOutcomeLabelVi(outcome: string, isExpert: boolean): string {
  const norm = outcome.trim().toLowerCase();
  if (norm === "useful") return isExpert ? "Hữu ích (useful)" : "Hữu ích rõ rệt";
  if (norm === "weak") return isExpert ? "Tác động yếu (weak)" : "Tác động nhẹ";
  if (norm === "no_gain") {
    return isExpert ? "Không cải thiện (no_gain)" : "Không cải thiện thêm";
  }
  return outcome || "—";
}

export function ReadinessEvidenceCharts({
  evidence,
  theme,
  audienceMode,
}: {
  evidence: ReadinessEvidenceResponse;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const isExpert = audienceMode === "expert";

  const [influenceZoom, setInfluenceZoom] = useState<"zoom" | "all">("zoom");
  const [psiZoom, setPsiZoom] = useState<"all" | "zoom">("all");

  // --- 1. Influence Tests (I1-I13) ---
  const validInfluence = useMemo(
    () =>
      evidence.influence_tests.filter(
        (t): t is InfluenceTestItem & { delta_hda: number } =>
          t.delta_hda !== null,
      ),
    [evidence.influence_tests],
  );

  const i1Test = useMemo(
    () => validInfluence.find((t) => t.test_id.toUpperCase() === "I1"),
    [validInfluence],
  );

  const displayedInfluence = useMemo(() => {
    const base =
      influenceZoom === "zoom" && i1Test
        ? validInfluence.filter((t) => t.test_id.toUpperCase() !== "I1")
        : validInfluence;
    return [...base].reverse();
  }, [validInfluence, influenceZoom, i1Test]);

  const influenceOption = useMemo<EChartsOption | null>(() => {
    if (displayedInfluence.length === 0) return null;

    const cats = displayedInfluence.map((t) => `${t.test_id} · ${t.name}`);
    const bounds: number[] = [0];
    for (const t of displayedInfluence) {
      bounds.push(t.delta_hda);
      if (t.ci_low_hda !== null) bounds.push(t.ci_low_hda);
      if (t.ci_high_hda !== null) bounds.push(t.ci_high_hda);
    }
    const rawMin = Math.min(...bounds);
    const rawMax = Math.max(...bounds);
    const span = Math.max(0.002, rawMax - rawMin);
    const xMin = Number((rawMin - span * 0.14).toFixed(4));
    const xMax = Number((rawMax + span * 0.14).toFixed(4));

    const data = displayedInfluence.map((t, idx) => {
      const outcome = t.outcome_hda.trim().toLowerCase();
      const color =
        outcome === "useful"
          ? palette.emerald
          : outcome === "weak"
            ? palette.amber
            : palette.neutral;
      const low = t.ci_low_hda ?? t.delta_hda;
      const high = t.ci_high_hda ?? t.delta_hda;
      return {
        value: [t.delta_hda, idx, low, high],
        itemStyle: { color },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
          const item = displayedInfluence[p.dataIndex ?? -1];
          if (!item) return "";
          const ciStr =
            item.ci_low_hda !== null && item.ci_high_hda !== null
              ? `[${item.ci_low_hda.toFixed(4)}, ${item.ci_high_hda.toFixed(4)}]`
              : "—";
          return `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(item.test_id)} · ${escapeHtml(item.name)}</div>
            ${isExpert ? `<div style="color:${palette.textMuted};margin-bottom:4px;font-family:${CHART_FONT_MONO};font-size:11px">${escapeHtml(item.features || "—")}</div>` : ""}
            <div>${isExpert ? "Δ Log Loss (HDA)" : "Mức thay đổi sai số dự đoán"}: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatSigned(item.delta_hda))}</strong></div>
            <div>Khoảng tin cậy 95%: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(ciStr)}</span></div>
            ${isExpert ? `<div>p (Holm): <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatPValue(item.p_holm_hda))}</span></div>` : ""}
            <div>Kết luận: <strong>${escapeHtml(getOutcomeLabelVi(item.outcome_hda, isExpert))}</strong></div>
            <div style="color:${palette.textMuted};margin-top:3px;font-size:11px">${escapeHtml(item.eval_seasons)} · ${escapeHtml(item.n_matches.toLocaleString("vi-VN"))} trận</div>`;
        },
      },
      grid: { top: 18, left: 165, right: 24, bottom: 48 },
      xAxis: {
        type: "value",
        min: xMin,
        max: xMax,
        name: isExpert
          ? "Δ Log Loss HDA (âm = giảm sai số dự đoán)"
          : "Mức thay đổi sai số (âm = dự đoán chính xác hơn)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.textPrimary,
          fontSize: 11,
          width: 152,
          overflow: "truncate",
        },
      },
      series: [
        {
          type: "custom",
          renderItem: (_params, api) => {
            const yIdx = Number(api.value(1));
            const mean = api.coord([Number(api.value(0)), yIdx]);
            const low = api.coord([Number(api.value(2)), yIdx]);
            const high = api.coord([Number(api.value(3)), yIdx]);
            const stroke = String(api.visual("color") ?? palette.neutral);
            const mx = mean[0] ?? 0;
            const my = mean[1] ?? 0;
            const lx = low[0] ?? mx;
            const ly = low[1] ?? my;
            const hx = high[0] ?? mx;
            const hy = high[1] ?? my;
            return {
              type: "group",
              children: [
                {
                  type: "line",
                  shape: { x1: lx, y1: ly, x2: hx, y2: hy },
                  style: { stroke, lineWidth: 2 },
                },
                {
                  type: "line",
                  shape: { x1: lx, y1: ly - 4, x2: lx, y2: ly + 4 },
                  style: { stroke, lineWidth: 1.5 },
                },
                {
                  type: "line",
                  shape: { x1: hx, y1: hy - 4, x2: hx, y2: hy + 4 },
                  style: { stroke, lineWidth: 1.5 },
                },
                {
                  type: "circle",
                  shape: { cx: mx, cy: my, r: 4.5 },
                  style: { fill: stroke },
                },
              ],
            };
          },
          data,
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: {
              color: palette.borderStrong,
              type: "dashed",
              width: 1.5,
            },
            data: [{ xAxis: 0 }],
          },
        },
      ],
    };
  }, [displayedInfluence, isExpert, palette, theme]);

  // --- 2. Strength Tests Dumbbell (P1-P6) ---
  const validStrength = useMemo(
    () =>
      evidence.strength_tests.filter(
        (t): t is StrengthTestItem & { r2_base: number; r2_new: number } =>
          t.r2_base !== null && t.r2_new !== null,
      ),
    [evidence.strength_tests],
  );

  const displayedStrength = useMemo(
    () => [...validStrength].reverse(),
    [validStrength],
  );

  const strengthOption = useMemo<EChartsOption | null>(() => {
    if (displayedStrength.length === 0) return null;

    const cats = displayedStrength.map((t) => `${t.test_id} · ${t.name}`);
    const vals = displayedStrength.flatMap((t) => [t.r2_base, t.r2_new]);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const xMin = Number(Math.max(0, minVal - 0.04).toFixed(3));
    const xMax = Number(Math.min(1, maxVal + 0.04).toFixed(3));

    const segmentData = displayedStrength.map((t, idx) => {
      const outcome = t.outcome.trim().toLowerCase();
      const color =
        outcome === "useful"
          ? palette.emerald
          : outcome === "weak"
            ? palette.amber
            : palette.neutral;
      return {
        value: [t.r2_base, t.r2_new, idx],
        itemStyle: { color },
      };
    });

    const baseScatter = displayedStrength.map((t, idx) => [t.r2_base, idx]);
    const newScatter = displayedStrength.map((t, idx) => {
      const outcome = t.outcome.trim().toLowerCase();
      const color =
        outcome === "useful"
          ? palette.emerald
          : outcome === "weak"
            ? palette.amber
            : palette.neutral;
      return {
        value: [t.r2_new, idx],
        itemStyle: { color },
      };
    });

    const baseLegend = isExpert ? "R² cơ sở (ppg)" : "Mốc cơ sở (Điểm/trận)";
    const newLegend = isExpert ? "R² sau bổ sung" : "Sau khi bổ sung";

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const item = displayedStrength[first?.dataIndex ?? -1];
          if (!item) return "";
          const gain = item.r2_new - item.r2_base;
          return `<div style="font-weight:600;margin-bottom:4px">${escapeHtml(item.test_id)} · ${escapeHtml(item.name)}</div>
            ${isExpert ? `<div style="color:${palette.textMuted};margin-bottom:4px;font-family:${CHART_FONT_MONO};font-size:11px">Đặc trưng: ${escapeHtml(item.features || "—")}</div>` : ""}
            <div>${escapeHtml(baseLegend)}: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.r2_base.toFixed(4))}</span></div>
            <div>${escapeHtml(newLegend)}: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.r2_new.toFixed(4))}</strong> (<span style="color:${palette.emerald};font-family:${CHART_FONT_MONO}">+${escapeHtml(gain.toFixed(4))}</span>)</div>
            ${isExpert ? `<div>Δ MSE: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.delta_mse !== null ? formatSigned(item.delta_mse) : "—")}</span></div>` : ""}
            <div>Kết luận: <strong>${escapeHtml(getOutcomeLabelVi(item.outcome, isExpert))}</strong></div>
            <div style="color:${palette.textMuted};margin-top:3px;font-size:11px">${escapeHtml(item.eval_seasons)} · ${escapeHtml(item.n_rows.toLocaleString("vi-VN"))} mẫu</div>`;
        },
      },
      legend: {
        top: 0,
        right: 12,
        textStyle: { color: palette.textSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 34, left: 160, right: 24, bottom: 48 },
      xAxis: {
        type: "value",
        min: xMin,
        max: xMax,
        name: isExpert
          ? "Hệ số giải thích R² (càng cao càng tốt)"
          : "Độ giải thích sức mạnh R² (càng cao càng chuẩn)",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.textPrimary,
          fontSize: 11,
          width: 146,
          overflow: "truncate",
        },
      },
      series: [
        {
          type: "custom",
          silent: true,
          renderItem: (_params, api) => {
            const yIdx = Number(api.value(2));
            const p1 = api.coord([Number(api.value(0)), yIdx]);
            const p2 = api.coord([Number(api.value(1)), yIdx]);
            const stroke = String(api.visual("color") ?? palette.neutral);
            return {
              type: "line",
              shape: {
                x1: p1[0] ?? 0,
                y1: p1[1] ?? 0,
                x2: p2[0] ?? 0,
                y2: p2[1] ?? 0,
              },
              style: { stroke, lineWidth: 3, opacity: 0.85 },
            };
          },
          data: segmentData,
          z: 1,
        },
        {
          name: baseLegend,
          type: "scatter",
          symbolSize: 10,
          itemStyle: {
            color: palette.surface,
            borderColor: palette.neutral,
            borderWidth: 2,
          },
          data: baseScatter,
          z: 2,
        },
        {
          name: newLegend,
          type: "scatter",
          symbolSize: 11,
          itemStyle: { color: palette.emerald },
          data: newScatter,
          z: 3,
        },
      ],
    };
  }, [displayedStrength, isExpert, palette, theme]);

  // --- 3. PCA Axis Stability ---
  const displayedAxes = useMemo<StyleAxisItem[]>(
    () => [...evidence.style_axes].reverse(),
    [evidence.style_axes],
  );

  const styleOption = useMemo<EChartsOption | null>(() => {
    if (displayedAxes.length === 0) return null;

    const cats = displayedAxes.map((ax) => `Trục ${ax.axis}`);
    const threshold = evidence.style_threshold;

    const data = displayedAxes.map((ax) => ({
      value: ax.stability ?? 0,
      itemStyle: {
        color: ax.usable
          ? palette.emerald
          : ax.stability !== null
            ? palette.rose
            : palette.neutral,
        borderRadius: [0, 6, 6, 0],
      },
      label: {
        show: true,
        position: "right" as const,
        color: ax.usable ? palette.emerald : palette.textMuted,
        fontFamily: CHART_FONT_MONO,
        fontSize: 11,
        fontWeight: ax.usable ? ("bold" as const) : ("normal" as const),
        formatter: () =>
          ax.stability !== null
            ? `${ax.stability.toFixed(3)} · ${ax.usable ? "Dùng được" : "Tạm ẩn"}`
            : "Chưa đủ · Tạm ẩn",
      },
    }));

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "item",
        formatter: (params: unknown) => {
          const p = params as { dataIndex?: number };
          const ax = displayedAxes[p.dataIndex ?? -1];
          if (!ax) return "";
          const loadingsHtml = ax.top_loadings
            .slice(0, 4)
            .map(
              (l) =>
                `${escapeHtml(l.feature)} (${escapeHtml(l.weight >= 0 ? "+" : "")}${escapeHtml(l.weight.toFixed(2))})`,
            )
            .join(", ");
          const stabilityStr =
            ax.stability !== null ? ax.stability.toFixed(3) : "Chưa đủ";
          return `<div style="font-weight:600;margin-bottom:4px">Chiều phong cách ${escapeHtml(ax.axis)}</div>
            <div>Độ ổn định giữa hai nửa dữ liệu: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(stabilityStr)}</strong> (ngưỡng ${escapeHtml(threshold.toFixed(2))})</div>
            <div>Mức giải thích lối chơi: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml((ax.explained * 100).toFixed(1))}%</span></div>
            <div>Trạng thái: <strong>${ax.usable ? "Dùng được trên web" : "Tạm ẩn do chưa ổn định"}</strong></div>
            ${loadingsHtml ? `<div style="color:${palette.textMuted};margin-top:4px;font-size:11px">${isExpert ? "Top loadings" : "Chỉ số tiêu biểu"}: ${loadingsHtml}</div>` : ""}`;
        },
      },
      grid: { top: 22, left: 68, right: 132, bottom: 38 },
      xAxis: {
        type: "value",
        min: 0,
        max: 1.0,
        name: "Độ ổn định giữa hai nửa dữ liệu",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textPrimary, fontWeight: 600, fontSize: 11.5 },
      },
      series: [
        {
          type: "bar",
          barWidth: 20,
          data,
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: palette.amber, type: "dashed", width: 1.8 },
            label: {
              formatter: `Ngưỡng ${threshold.toFixed(2)}`,
              color: palette.amber,
              fontFamily: CHART_FONT_MONO,
              fontSize: 10.5,
              position: "insideEndTop",
            },
            data: [{ xAxis: threshold }],
          },
        },
      ],
    };
  }, [displayedAxes, evidence.style_threshold, isExpert, palette, theme]);

  // --- 4. PSI Drift Lollipop ---
  const sortedPsi = useMemo(() => {
    return evidence.psi_drift
      .filter(
        (d): d is PsiDriftItem & { psi_train_current: number } =>
          d.psi_train_current !== null && d.psi_train_current >= 0.05,
      )
      .sort((a, b) => b.psi_train_current - a.psi_train_current);
  }, [evidence.psi_drift]);

  const maxPsiValue = useMemo(
    () =>
      sortedPsi.reduce(
        (acc, item) => Math.max(acc, item.psi_train_current),
        0,
      ),
    [sortedPsi],
  );

  const displayedPsi = useMemo(() => [...sortedPsi].reverse(), [sortedPsi]);

  const psiOption = useMemo<EChartsOption | null>(() => {
    if (displayedPsi.length === 0) return null;

    const zoomCap = 1.5;
    const isZoomed = psiZoom === "zoom" && maxPsiValue > zoomCap;
    const cats = displayedPsi.map((d) => d.feature);

    const stemData = displayedPsi.map((d) => {
      const raw = d.psi_train_current;
      const plotted = isZoomed ? Math.min(raw, zoomCap) : raw;
      const color =
        raw >= 0.25
          ? palette.rose
          : raw >= 0.1
            ? palette.amber
            : palette.emerald;
      return {
        value: plotted,
        itemStyle: { color, borderRadius: [0, 3, 3, 0] },
      };
    });

    const headData = displayedPsi.map((d, idx) => {
      const raw = d.psi_train_current;
      const plotted = isZoomed ? Math.min(raw, zoomCap) : raw;
      const color =
        raw >= 0.25
          ? palette.rose
          : raw >= 0.1
            ? palette.amber
            : palette.emerald;
      return {
        value: [plotted, idx],
        itemStyle: { color },
        label: {
          show: true,
          position: "right" as const,
          color: raw >= 0.25 ? palette.rose : palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
          formatter: () =>
            isZoomed && raw > zoomCap ? `${raw.toFixed(2)} →` : raw.toFixed(3),
        },
      };
    });

    return {
      tooltip: {
        ...getLabTooltipStyle(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const item = displayedPsi[first?.dataIndex ?? -1];
          if (!item) return "";
          const psiDevStr =
            item.psi_train_dev !== null ? item.psi_train_dev.toFixed(4) : "—";
          return `<div style="font-weight:600;margin-bottom:4px;font-family:${CHART_FONT_MONO}">${escapeHtml(item.feature)}</div>
            <div>Nhóm: <strong>${escapeHtml(item.group || "—")}</strong> · Trạng thái: <strong>${escapeHtml(item.status || "—")}</strong></div>
            <div>PSI (Train → Hiện tại): <strong style="font-family:${CHART_FONT_MONO};color:${item.psi_train_current >= 0.25 ? palette.rose : palette.emerald}">${escapeHtml(item.psi_train_current.toFixed(4))}</strong></div>
            <div>PSI (Train → Dev): <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(psiDevStr)}</span></div>
            ${item.condition ? `<div style="color:${palette.textMuted};margin-top:4px;font-size:11px">Điều kiện: ${escapeHtml(item.condition)}</div>` : ""}`;
        },
      },
      grid: { top: 24, left: 170, right: 64, bottom: 44 },
      xAxis: {
        type: "value",
        min: 0,
        ...(isZoomed ? { max: zoomCap } : {}),
        name: isExpert
          ? "PSI Train → Current (vượt 0.25 tự chuyển sang conditional)"
          : "Mức biến động phân phối PSI (vượt 0.25 tự gắn lưu ý)",
        nameLocation: "middle",
        nameGap: 28,
        nameTextStyle: { color: palette.textMuted, fontSize: 11 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.textPrimary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 10.5,
          width: 156,
          overflow: "truncate",
        },
      },
      series: [
        {
          type: "bar",
          barWidth: 3,
          data: stemData,
          z: 1,
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: palette.rose, type: "dashed", width: 1.8 },
            label: {
              formatter: "Ngưỡng 0.25",
              color: palette.rose,
              fontFamily: CHART_FONT_MONO,
              fontSize: 10.5,
              position: "insideEndTop",
            },
            data: [{ xAxis: 0.25 }],
          },
        },
        {
          type: "scatter",
          symbolSize: 9,
          data: headData,
          z: 2,
        },
      ],
    };
  }, [displayedPsi, isExpert, maxPsiValue, psiZoom, palette, theme]);

  // --- Track Gate & Feature Registry Metrics ---
  const { track_gate: trackGate, feature_status_counts: featureCounts } = evidence;
  const trackRatio =
    trackGate.min_resolved > 0
      ? Math.min(1, trackGate.resolved / trackGate.min_resolved)
      : 0;
  const trackPct = Math.round(trackRatio * 100);
  const totalFeaturesRegistered = Object.values(featureCounts).reduce(
    (sum, n) => sum + n,
    0,
  );

  return (
    <section aria-label="Bằng chứng kiểm định khoa học" className="space-y-4">
      <div>
        <h2 className="text-base font-bold tracking-tight text-ink">
          {isExpert
            ? "Bằng chứng kiểm định khoa học & độ ổn định"
            : "Bằng chứng kiểm định & độ ổn định dữ liệu"}
        </h2>
        <p className="text-xs text-ink-muted mt-0.5">
          {isExpert
            ? "Kết quả kiểm định giả thuyết (I1–I13), sức mạnh thật (P1–P6), độ ổn định trục phong cách PCA, cổng công bố live và mức trôi phân phối PSI."
            : "Tổng hợp kết quả thử nghiệm chứng minh yếu tố nào giúp dự đoán chính xác hơn, chiều lối chơi nào ổn định và dữ liệu mới có biến động bất thường không."}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* 1. Influence Tests (I1-I13) */}
        <article className="dash-card min-w-0">
          <div className="dash-card-header">
            <div className="min-w-0">
              <h3 className="dash-card-title">
                {isExpert
                  ? "1. Kiểm định mức cải thiện HDA (I1–I13)"
                  : "1. Yếu tố giúp dự đoán chính xác hơn (I1–I13)"}
              </h3>
              <p className="dash-card-subtitle">
                {isExpert
                  ? "Mức giảm Log Loss (Δ HDA) và khoảng tin cậy 95% (Holm adjusted)"
                  : "Thanh lệch về bên trái (giá trị âm) cho thấy yếu tố giúp giảm sai số dự đoán"}
              </p>
            </div>
            {i1Test ? (
              <SegmentedControl
                ariaLabel="Thu phóng biểu đồ kiểm định I1–I13"
                value={influenceZoom}
                onChange={setInfluenceZoom}
                options={[
                  { value: "zoom", label: "Thu phóng I2–I13" },
                  { value: "all", label: "Toàn bộ I1–I13" },
                ]}
              />
            ) : null}
          </div>

          <div className="dash-card-body space-y-3">
            {i1Test ? (
              <div className="rounded-lg border border-positive-border bg-positive-bg/45 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-ink">
                  <strong className="font-mono">I1 · {i1Test.name}:</strong>{" "}
                  Yếu tố vượt trội nhất, giúp giảm{" "}
                  {isExpert ? "Log Loss" : "sai số dự đoán"}{" "}
                  <strong className="font-mono text-positive-ink">
                    {formatSigned(i1Test.delta_hda)}
                  </strong>
                  {isExpert
                    ? ` (p Holm ${formatPValue(i1Test.p_holm_hda)})`
                    : ""}
                  .
                </span>
                <Badge size="sm" tone="positive">
                  {isExpert ? "Vượt trội · useful" : "Tác động vượt trội"}
                </Badge>
              </div>
            ) : null}

            {influenceOption ? (
              <EChartBase
                option={influenceOption}
                height={Math.max(300, displayedInfluence.length * 26 + 80)}
                ariaLabel="Biểu đồ Forest kiểm định I1 đến I13"
              />
            ) : (
              <div className="py-10 text-center text-xs text-ink-muted">
                Chưa có dữ liệu kiểm định ảnh hưởng (influence_tests.csv).
              </div>
            )}
          </div>
        </article>

        {/* 2. Strength Tests (P1-P6) */}
        <article className="dash-card min-w-0">
          <div className="dash-card-header">
            <div className="min-w-0">
              <h3 className="dash-card-title">
                {isExpert
                  ? "2. Kiểm định mô-đun Sức mạnh thật (P1–P6)"
                  : "2. Chỉ số phản ánh sức mạnh đội bóng (P1–P6)"}
              </h3>
              <p className="dash-card-subtitle">
                {isExpert
                  ? "So sánh R² cơ sở (ppg) → R² sau khi bổ sung từng chỉ số sức mạnh"
                  : "So sánh mức độ giải thích trước và sau khi bổ sung từng chỉ số so với điểm/trận"}
              </p>
            </div>
            <Badge size="sm" tone="info">
              <TrendingUp size={11} />
              {validStrength.length} phép thử
            </Badge>
          </div>

          <div className="dash-card-body">
            {strengthOption ? (
              <EChartBase
                option={strengthOption}
                height={Math.max(320, displayedStrength.length * 42 + 96)}
                ariaLabel="Biểu đồ Dumbbell so sánh R2 trước và sau cho P1 đến P6"
              />
            ) : (
              <div className="py-10 text-center text-xs text-ink-muted">
                Chưa có dữ liệu kiểm định sức mạnh (strength_tests.csv).
              </div>
            )}
          </div>
        </article>

        {/* 3. PCA Axis Stability & Track Record Gate */}
        <article className="dash-card flex flex-col justify-between min-w-0">
          <div className="dash-card-header">
            <div className="min-w-0">
              <h3 className="dash-card-title">
                {isExpert
                  ? "3. Độ ổn định trục PCA & Cổng Track Record"
                  : "3. Độ ổn định chiều lối chơi & Tiến độ kiểm chứng"}
              </h3>
              <p className="dash-card-subtitle">
                Ngưỡng mở chiều lối chơi (≥{" "}
                {evidence.style_threshold.toFixed(2)}) và tiến độ tích lũy trận
                thực tế
              </p>
            </div>
            <Badge
              size="sm"
              tone={trackGate.publish ? "positive" : "warning"}
            >
              {trackGate.publish
                ? "Đã mở công bố"
                : `${trackGate.resolved}/${trackGate.min_resolved} trận thực tế`}
            </Badge>
          </div>

          <div className="dash-card-body space-y-4">
            {styleOption ? (
              <EChartBase
                option={styleOption}
                height={Math.max(190, displayedAxes.length * 46 + 68)}
                ariaLabel="Biểu đồ độ ổn định các trục phong cách PCA"
              />
            ) : null}

            {/* Top loadings: directly shown in expert mode, <details> in general mode */}
            {evidence.style_axes.length > 0 ? (
              isExpert ? (
                <div className="rounded-lg border border-hairline bg-subtle/40 p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-ink-muted uppercase tracking-wide">
                    Top Loadings theo trục (Chế độ chuyên sâu)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {evidence.style_axes.map((ax) => (
                      <div
                        key={`expert-ax-${ax.axis}`}
                        className="rounded-md border border-hairline bg-surface p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1 text-xs font-semibold text-ink">
                          <span>
                            Trục {ax.axis} ({(ax.explained * 100).toFixed(1)}%)
                          </span>
                          <Badge
                            size="sm"
                            tone={ax.usable ? "positive" : "neutral"}
                          >
                            {ax.usable ? "Dùng được" : "Khóa"}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ax.top_loadings.map((l) => (
                            <span
                              key={`ax-${ax.axis}-${l.feature}`}
                              className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary"
                            >
                              {l.feature} ({l.weight >= 0 ? "+" : ""}
                              {l.weight.toFixed(2)})
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <details className="rounded-lg border border-hairline bg-subtle/35">
                  <summary className="px-3.5 py-2 text-xs font-medium text-ink-secondary cursor-pointer select-none hover:text-ink">
                    Xem chi tiết các chỉ số đóng góp vào từng chiều lối chơi
                  </summary>
                  <div className="border-t border-hairline p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {evidence.style_axes.map((ax) => (
                      <div
                        key={`gen-ax-${ax.axis}`}
                        className="rounded-md border border-hairline bg-surface p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1 text-xs font-semibold text-ink">
                          <span>
                            Chiều {ax.axis} ({(ax.explained * 100).toFixed(1)}%)
                          </span>
                          {!ax.usable ? (
                            <Lock size={11} className="text-ink-muted" />
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ax.top_loadings.map((l) => (
                            <span
                              key={`gen-ax-${ax.axis}-${l.feature}`}
                              className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary"
                            >
                              {l.feature} ({l.weight >= 0 ? "+" : ""}
                              {l.weight.toFixed(2)})
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              )
            ) : null}

            {/* Track Record Gate Progress Card */}
            <div className="rounded-xl border border-hairline bg-subtle/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-ink">
                    {isExpert
                      ? "Track Record Gate (Cổng công bố hiệu năng thực tế)"
                      : "Cổng kiểm chứng thực tế (tối thiểu 30 trận)"}
                  </div>
                  <div className="text-[11.5px] text-ink-muted mt-0.5">
                    {trackGate.publish
                      ? "Đã đủ cỡ mẫu tối thiểu để công bố tỷ lệ dự đoán chính xác."
                      : "Đang tích lũy (tạm khóa bảng điểm chính xác live để tránh nhiễu cỡ mẫu nhỏ)."}
                  </div>
                </div>
                <div className="font-mono text-sm font-bold text-ink tabular-nums">
                  {trackGate.resolved} / {trackGate.min_resolved} trận
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-canvas border border-hairline overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      trackGate.publish
                        ? "bg-positive-mark"
                        : "bg-warning-mark",
                    )}
                    style={{ width: `${trackPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted font-mono">
                  <span>Tiến độ: {trackPct}%</span>
                  <span>
                    Tổng dự đoán đã lưu:{" "}
                    {trackGate.predictions.toLocaleString("vi-VN")}
                  </span>
                </div>
              </div>

              {totalFeaturesRegistered > 0 ? (
                <div className="pt-2.5 border-t border-hairline flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-ink-muted mr-1">
                    Kho chỉ số ({totalFeaturesRegistered}):
                  </span>
                  {Object.entries(featureCounts).map(([statusKey, count]) => {
                    const meta = FEATURE_STATUS_META[statusKey.toLowerCase()];
                    const label = meta
                      ? isExpert
                        ? meta.expertLabel
                        : meta.generalLabel
                      : statusKey;
                    return (
                      <Badge
                        key={statusKey}
                        size="sm"
                        tone={meta?.tone ?? "neutral"}
                      >
                        {label}: <strong className="font-mono">{count}</strong>
                      </Badge>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </article>

        {/* 4. PSI Drift Lollipop */}
        <article className="dash-card min-w-0">
          <div className="dash-card-header">
            <div className="min-w-0">
              <h3 className="dash-card-title flex items-center gap-2">
                <ShieldAlert size={15} className="text-ink-muted shrink-0" />
                <span>
                  {isExpert
                    ? "4. Độ trôi phân phối đặc trưng (PSI ≥ 0.05)"
                    : "4. Biến động dữ liệu giữa mùa cũ và hiện tại (PSI ≥ 0.05)"}
                </span>
              </h3>
              <p className="dash-card-subtitle">
                {isExpert
                  ? "So sánh tập Train với hiện tại; vượt vạch đỏ 0.25 tự động chuyển sang conditional"
                  : "Kiểm tra sự thay đổi phân phối dữ liệu; vượt vạch đỏ 0.25 sẽ tự động gắn lưu ý theo dõi"}
              </p>
            </div>
            {maxPsiValue > 1.5 ? (
              <SegmentedControl
                ariaLabel="Thu phóng biểu đồ PSI Drift"
                value={psiZoom}
                onChange={setPsiZoom}
                options={[
                  { value: "all", label: "Toàn bộ" },
                  { value: "zoom", label: "Thu phóng ≤ 1.5" },
                ]}
              />
            ) : null}
          </div>

          <div className="dash-card-body">
            {psiOption ? (
              <EChartBase
                option={psiOption}
                height={Math.max(320, displayedPsi.length * 25 + 80)}
                ariaLabel="Biểu đồ PSI Drift của các đặc trưng"
              />
            ) : (
              <div className="py-10 text-center text-xs text-ink-muted">
                Không có đặc trưng nào có PSI ≥ 0.05.
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
