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
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type {
  InfluenceTestItem,
  PsiDriftItem,
  ReadinessEvidenceResponse,
  StrengthTestItem,
  StyleAxisItem,
} from "@/types/readiness";

const FEATURE_STATUS_LABELS: Record<string, string> = {
  approved: "Dùng được",
  conditional: "Có điều kiện",
  rejected: "Đã loại",
};

function formatSigned(val: number, digits = 4): string {
  return `${val >= 0 ? "+" : ""}${val.toFixed(digits)}`;
}

function formatPValue(val: number | null): string {
  if (val === null) return "—";
  if (val < 0.0001) return "< 0.0001";
  return val.toFixed(4);
}

function getOutcomeLabelVi(outcome: string): string {
  const norm = outcome.trim().toLowerCase();
  if (norm === "useful") return "Có cải thiện";
  if (norm === "weak") return "Chưa đủ bằng chứng";
  if (norm === "no_gain") return "Không cải thiện";
  return "Chưa xác định";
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
      influenceZoom === "zoom" && i1Test && validInfluence.length > 1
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
            ${isExpert ? `<div style="color:${palette.textMuted};margin-bottom:4px;font-family:${CHART_FONT_MONO};font-size:12px">${escapeHtml(item.features || "—")}</div>` : ""}
            <div>${isExpert ? "Thay đổi Log Loss" : "Mức giảm sai số xác suất"}: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatSigned(item.delta_hda))}</strong></div>
            <div>Khoảng tin cậy 95%: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(ciStr)}</span></div>
            ${isExpert ? `<div>p hiệu chỉnh Holm: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatPValue(item.p_holm_hda))}</span></div>` : ""}
            <div>Kết quả: <strong>${escapeHtml(getOutcomeLabelVi(item.outcome_hda))}</strong></div>
            <div style="color:${palette.textMuted};margin-top:3px;font-size:12px">${escapeHtml(item.eval_seasons)} · ${escapeHtml(item.n_matches.toLocaleString("vi-VN"))} trận</div>`;
        },
      },
      grid: { top: 14, left: 118, right: 24, bottom: 46 },
      xAxis: {
        type: "value",
        min: xMin,
        max: xMax,
        name: isExpert ? "Thay đổi Log Loss (âm = giảm)" : "Mức giảm sai số xác suất (âm = tốt hơn)",
        nameLocation: "middle",
        nameGap: 32,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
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
          fontSize: 12,
          width: 108,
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
            label: { show: false },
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
    const xMin = Number((minVal - 0.04).toFixed(3));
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

    const baseLegend = "Chỉ dùng điểm/trận";
    const newLegend = "Có thêm chỉ số";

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
            ${isExpert ? `<div style="color:${palette.textMuted};margin-bottom:4px;font-family:${CHART_FONT_MONO};font-size:12px">Đặc trưng: ${escapeHtml(item.features || "—")}</div>` : ""}
            <div>${escapeHtml(baseLegend)}: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.r2_base.toFixed(4))}</span></div>
            <div>${escapeHtml(newLegend)}: <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.r2_new.toFixed(4))}</strong> (<span style="font-family:${CHART_FONT_MONO}">${escapeHtml(formatSigned(gain))}</span>)</div>
            ${isExpert ? `<div>Δ MSE: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.delta_mse !== null ? formatSigned(item.delta_mse) : "—")}</span></div>` : ""}
            <div>${isExpert ? "Kết quả theo MSE" : "Kết quả theo sai số dự báo"}: <strong>${escapeHtml(getOutcomeLabelVi(item.outcome))}</strong></div>
            <div style="color:${palette.textMuted};margin-top:3px;font-size:12px">${escapeHtml(item.eval_seasons)} · ${escapeHtml(item.n_rows.toLocaleString("vi-VN"))} mẫu</div>`;
        },
      },
      legend: {
        top: 0,
        right: 12,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 36, left: 118, right: 24, bottom: 46 },
      xAxis: {
        type: "value",
        min: xMin,
        max: xMax,
        name: isExpert ? "R² (cao hơn là tốt hơn)" : "Mức giải thích kết quả (cao hơn = tốt hơn)",
        nameLocation: "middle",
        nameGap: 32,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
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
          fontSize: 12,
          width: 108,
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
          color: raw >= 0.25 ? palette.roseText : palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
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
            <div>Trạng thái: <strong>${escapeHtml(FEATURE_STATUS_LABELS[item.status.toLowerCase()] ?? (item.status || "Chưa xác định"))}</strong></div>
            <div>PSI (đầu mùa huấn luyện → hiện tại): <strong style="font-family:${CHART_FONT_MONO}">${escapeHtml(item.psi_train_current.toFixed(4))}</strong></div>
            ${isExpert ? `<div>PSI (tập huấn luyện → tập phát triển): <span style="font-family:${CHART_FONT_MONO}">${escapeHtml(psiDevStr)}</span></div>` : ""}
            ${isExpert && item.condition ? `<div style="color:${palette.textMuted};margin-top:4px;font-size:12px">Điều kiện: ${escapeHtml(item.condition)}</div>` : ""}`;
        },
      },
      grid: { top: 24, left: 118, right: 68, bottom: 42 },
      xAxis: {
        type: "value",
        min: 0,
        ...(isZoomed ? { max: zoomCap } : {}),
        name: "PSI",
        nameLocation: "middle",
        nameGap: 30,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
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
          fontSize: 12,
          width: 108,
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
              formatter: "Mốc 0,25",
              color: palette.roseText,
              fontFamily: CHART_FONT_MONO,
              fontSize: 12,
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

  return (
    <section aria-label="Kết quả kiểm định" className="grid grid-cols-1 gap-x-8 gap-y-6 xl:grid-cols-2">
      <article className="min-w-0 space-y-3 border-t border-hairline pt-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="dash-card-title">Dự đoán thắng, hòa, thua</h3>
            <p className="dash-card-subtitle inline-flex flex-wrap items-center gap-1">
              {isExpert
                ? "So sánh Log Loss trước và sau khi thêm từng nhóm chỉ số."
                : "So sánh độ chính xác xác suất trước và sau khi thêm từng nhóm chỉ số."}
              <TermHelp term="log_loss" />
            </p>
          </div>
          {i1Test && validInfluence.length > 1 ? (
            <SegmentedControl
              ariaLabel="Chọn các phép thử hiển thị"
              value={influenceZoom}
              onChange={setInfluenceZoom}
              options={[
                { value: "zoom", label: "Ẩn Elo" },
                { value: "all", label: "Tất cả" },
              ]}
            />
          ) : null}
        </div>
        {i1Test && validInfluence.length > 1 && influenceZoom === "zoom" ? (
          <p className="text-xs text-ink-secondary">
            I1 · {i1Test.name} có mức thay đổi{" "}
            <strong className="font-mono tabular-nums">{formatSigned(i1Test.delta_hda)}</strong>.
            Chọn “Tất cả” để xem trên cùng thang đo.
          </p>
        ) : null}
        {influenceOption ? (
          <EChartBase
            option={influenceOption}
            height={Math.max(225, displayedInfluence.length * 26 + 70)}
            ariaLabel="Thay đổi Log Loss và khoảng tin cậy 95% của từng phép thử"
          />
        ) : (
          <p className="text-xs text-ink-muted">Báo cáo chưa có kết quả cho các phép thử này.</p>
        )}
      </article>

      <article className="min-w-0 space-y-3 border-t border-hairline pt-4">
        <div>
          <h3 className="dash-card-title">Dự báo điểm trung bình mỗi trận đến hết mùa</h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? "So sánh R² khi dùng điểm/trận đã có và khi thêm từng chỉ số."
              : "So sánh mức giải thích kết quả khi chỉ dùng điểm/trận với khi thêm chỉ số khác."}
          </p>
        </div>
        {strengthOption ? (
          <EChartBase
            option={strengthOption}
            height={Math.max(240, displayedStrength.length * 34 + 92)}
            ariaLabel="So sánh R² trước và sau khi bổ sung chỉ số"
          />
        ) : (
          <p className="text-xs text-ink-muted">Báo cáo chưa có số liệu so sánh.</p>
        )}
      </article>

      <StyleStabilityChart evidence={evidence} theme={theme} showLoadings={isExpert} />

      <article className="min-w-0 space-y-3 border-t border-hairline pt-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="dash-card-title">Thay đổi phân phối dữ liệu (PSI)</h3>
            <p className="dash-card-subtitle">
              So sánh mùa hiện tại với cùng số trận đầu mùa của các mùa huấn luyện.
              Biểu đồ hiện tối đa 15 biến có PSI từ 0,05 trở lên.
            </p>
          </div>
          {maxPsiValue > 1.5 ? (
            <SegmentedControl
              ariaLabel="Chọn thang đo PSI"
              value={psiZoom}
              onChange={setPsiZoom}
              options={[
                { value: "all", label: "Toàn bộ" },
                { value: "zoom", label: "Trục đến 1,5" },
              ]}
            />
          ) : null}
        </div>
        {psiOption ? (
          <EChartBase
            option={psiOption}
            height={Math.max(210, displayedPsi.length * 25 + 66)}
            ariaLabel="PSI của các biến, với mốc cảnh báo 0,25"
          />
        ) : (
          <p className="text-xs text-ink-muted">Báo cáo chưa có giá trị PSI từ 0,05 trở lên.</p>
        )}
      </article>
    </section>
  );
}

export function StyleStabilityChart({
  evidence,
  theme,
  showLoadings = false,
}: {
  evidence: Pick<ReadinessEvidenceResponse, "style_axes" | "style_threshold">;
  theme: "dark" | "light";
  showLoadings?: boolean;
}) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const amberText = theme === "dark" ? "#FBBF24" : "#92400E";
  const displayedAxes = useMemo<StyleAxisItem[]>(
    () => [...evidence.style_axes].reverse(),
    [evidence.style_axes],
  );

  const styleOption = useMemo<EChartsOption | null>(() => {
    if (displayedAxes.length === 0) return null;

    const cats = displayedAxes.map((ax) =>
      ax.stability === null ? `Trục ${ax.axis}\nChưa đo` : `Trục ${ax.axis}`,
    );
    const threshold = evidence.style_threshold;

    const data = displayedAxes.map((ax) => ({
      value: ax.stability ?? "-",
      itemStyle: {
        color: ax.usable
          ? palette.emerald
          : ax.stability !== null
            ? palette.rose
            : palette.neutral,
        borderRadius: [0, 6, 6, 0],
      },
      label: {
        show: ax.stability !== null,
        position: "right" as const,
        color: ax.usable ? palette.emeraldText : palette.textMuted,
        fontFamily: CHART_FONT_MONO,
        fontSize: 12,
        fontWeight: ax.usable ? ("bold" as const) : ("normal" as const),
        formatter: () => `${ax.stability?.toFixed(3)} · ${ax.usable ? "Dùng được" : "Tạm ẩn"}`,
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
          return `<div style="font-weight:600;margin-bottom:4px">Trục ${escapeHtml(ax.axis)}</div>
            <div>Tỷ lệ biến thiên được giải thích: <span style="font-family:${CHART_FONT_MONO}">${escapeHtml((ax.explained * 100).toFixed(1))}%</span></div>`;
        },
      },
      grid: { top: 24, left: 68, right: 138, bottom: 42 },
      xAxis: {
        type: "value",
        min: 0,
        max: 1.0,
        name: "Độ ổn định (0–1)",
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
          hideOverlap: true,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      yAxis: {
        type: "category",
        data: cats,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.textPrimary, fontWeight: 600, fontSize: 12 },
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
              color: amberText,
              fontFamily: CHART_FONT_MONO,
              fontSize: 12,
              position: "insideEndTop",
            },
            data: [{ xAxis: threshold }],
          },
        },
      ],
    };
  }, [amberText, displayedAxes, evidence.style_threshold, palette, theme]);

  return (
    <div className="min-w-0 space-y-2">
      <div>
        <h3 className="dash-card-title">Độ ổn định theo trục</h3>
        <p className="dash-card-subtitle">
          So sánh các mùa bắt đầu vào năm chẵn và năm lẻ.
        </p>
      </div>
      {styleOption ? (
        <EChartBase
          option={styleOption}
          height={Math.max(170, displayedAxes.length * 40 + 65)}
          ariaLabel="Độ ổn định và trạng thái sử dụng của các trục lối chơi"
        />
      ) : (
        <p className="text-xs text-ink-muted">Báo cáo chưa có kết quả kiểm tra trục lối chơi.</p>
      )}
      {showLoadings && evidence.style_axes.some((axis) => axis.top_loadings.length > 0) ? (
        <details className="text-xs">
          <summary className="inline-flex min-h-[44px] md:min-h-[28px] cursor-pointer items-center font-medium text-ink-secondary">
            Biến có trọng số lớn theo trục
          </summary>
          <dl className="mt-2 divide-y divide-hairline">
            {evidence.style_axes.filter((axis) => axis.top_loadings.length > 0).map((axis) => (
              <div key={axis.axis} className="flex flex-wrap gap-x-2 py-2">
                <dt className="font-semibold text-ink">Trục {axis.axis}</dt>
                <dd className="break-words font-mono text-ink-secondary tabular-nums">
                  {axis.top_loadings.map((item) => (
                    `${item.feature} (${formatSigned(item.weight, 2)})`
                  )).join(" · ")}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </div>
  );
}
