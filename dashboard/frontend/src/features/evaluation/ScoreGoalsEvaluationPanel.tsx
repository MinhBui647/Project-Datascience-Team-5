"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { AlertTriangle } from "lucide-react";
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
import type { ScoreEvaluationSummary } from "@/types/forecast";

type ScorePanelTab = "distribution" | "goals";

function formatMethodLabel(key: string, fallback: string, isExpert: boolean): string {
  if (isExpert) return fallback;
  if (key === "naive_mode") return fallback;
  if (key === "likeliest_score") return "Tỷ số khả dĩ nhất (Mô hình)";
  if (key === "consistent_pair") return "Tỷ số khớp kết quả chính";
  return fallback;
}

function formatMethodMechanism(
  key: string,
  fallback: string,
  modeScore: string,
  isExpert: boolean,
): string {
  if (isExpert) return fallback;
  if (key === "naive_mode") {
    return `Luôn dự đoán tỷ số xuất hiện nhiều nhất (${modeScore})`;
  }
  if (key === "likeliest_score") {
    return "Chọn tỷ số có xác suất cao nhất từ bảng phân phối 11×11 (0–10 bàn)";
  }
  if (key === "consistent_pair") {
    return "Chọn tỷ số khả dĩ nhất khớp với kết quả Thắng / Hòa / Thua";
  }
  return fallback;
}

export function ScoreGoalsEvaluationPanel({
  scoreEvaluation,
  theme,
  audienceMode,
}: {
  scoreEvaluation: ScoreEvaluationSummary;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  const isExpert = audienceMode === "expert";
  const [tab, setTab] = useState<ScorePanelTab>("distribution");

  const distChartOption = useMemo<EChartsOption | null>(() => {
    const rows = scoreEvaluation.top_score_distribution;
    if (!rows.length) return null;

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
            `<div style="font-weight:600;margin-bottom:4px">Tỷ số ${escapeHtml(row.score)}</div>`,
            `<div style="color:${palette.sky}">Thực tế: <b>${escapeHtml(row.actual_count)} trận</b> (${escapeHtml(row.actual_pct.toFixed(2))}%)</div>`,
            `<div style="color:${palette.violetText}">Mô hình chọn (${isExpert ? "likeliest_score" : "khả dĩ nhất"}): <b>${escapeHtml(row.pred_count)} trận</b> (${escapeHtml(row.pred_pct.toFixed(2))}%)</div>`,
          ].join("");
        },
      },
      legend: {
        top: 0,
        itemGap: 16,
        textStyle: { color: palette.textSecondary, fontSize: 12 },
      },
      grid: { top: 42, left: 48, right: 16, bottom: 38 },
      xAxis: {
        type: "category",
        data: rows.map((r) => r.score),
        axisLabel: {
          color: palette.textSecondary,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        axisTick: { show: false },
      },
      yAxis: {
        type: "value",
        name: "Số trận",
        nameTextStyle: { color: palette.textMuted, fontSize: 12 },
        axisLabel: {
          color: palette.textMuted,
          fontFamily: CHART_FONT_MONO,
          fontSize: 12,
        },
        splitLine: { lineStyle: { color: palette.hairline } },
      },
      series: [
        {
          name: "Thực tế (Ground Truth)",
          type: "bar",
          barMaxWidth: 22,
          itemStyle: { color: palette.sky, borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => r.actual_count),
        },
        {
          name: isExpert
            ? "Mô hình (likeliest_score)"
            : "Mô hình (Tỷ số khả dĩ nhất)",
          type: "bar",
          barMaxWidth: 22,
          itemStyle: { color: palette.violet, borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => r.pred_count),
        },
      ],
    };
  }, [scoreEvaluation.top_score_distribution, theme, palette, isExpert]);

  const likeliestMethod = scoreEvaluation.exact_score_methods.find(
    (m) => m.key === "likeliest_score",
  );
  const naiveMethod = scoreEvaluation.exact_score_methods.find(
    (m) => m.key === "naive_mode",
  );
  const ratioMultiple =
    scoreEvaluation.mode_actual_pct > 0
      ? scoreEvaluation.mode_pred_pct / scoreEvaluation.mode_actual_pct
      : 0;
  const varAbsDiffPct = Math.abs(scoreEvaluation.away_vs_home_var_diff_pct);
  const varComparisonWord =
    scoreEvaluation.away_vs_home_var_diff_pct <= 0 ? "thấp hơn" : "cao hơn";

  return (
    <section
      aria-label="Đánh giá mô hình dự đoán bàn thắng và tỷ số"
      className="dash-card"
    >
      <div className="dash-card-header flex-wrap gap-3">
        <div>
          <h3 className="dash-card-title">
            {isExpert
              ? `Đánh giá dự đoán Tỷ số & Bàn thắng (N = ${scoreEvaluation.n_valid.toLocaleString("vi-VN")})`
              : `Đánh giá dự đoán tỷ số & bàn thắng (${scoreEvaluation.n_valid.toLocaleString("vi-VN")} trận)`}
          </h3>
          <p className="dash-card-subtitle max-w-[72ch]">
            {tab === "distribution"
              ? isExpert
                ? "Đối chiếu phân phối Top 10 tỷ số thực tế vs likeliest_score, Naive Mode Baseline, Poisson Log-Likelihood và Brier Score (Tổng ≥ 3 bàn)."
                : "So sánh tỷ số mô hình dự đoán với thực tế, mốc đoán cố định phổ biến nhất và chất lượng toàn bảng xác suất tỷ số."
              : isExpert
                ? "Thống kê mô tả (Mean, Std, Var) và sai số ước lượng (MAE, RMSE) cho bàn thắng Nhà/Khách, Hiệu số và Tổng số bàn."
                : "Mức độ phân tán thực tế và sai số dự kiến cho bàn thắng chủ nhà, đội khách, hiệu số và tổng số bàn thắng."}
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Chế độ xem đánh giá tỷ số và bàn thắng"
          value={tab}
          onChange={setTab}
          options={[
            { value: "distribution", label: "Phân phối tỷ số & Baseline" },
            { value: "goals", label: "Bàn thắng, Hiệu số & Phương sai" },
          ]}
        />
      </div>

      <div className="dash-card-body space-y-4">
        {tab === "distribution" ? (
          <>
            {distChartOption ? (
              <EChartBase
                option={distChartOption}
                height={285}
                ariaLabel="Biểu đồ so sánh phân phối Top 10 tỷ số thực tế và dự đoán"
              />
            ) : null}

            <div className="rounded-lg border border-warning-border/70 bg-warning-bg/40 px-4 py-3 flex items-start gap-3">
              <AlertTriangle
                size={16}
                aria-hidden="true"
                className="text-warning-ink shrink-0 mt-0.5"
              />
              <div className="text-xs text-ink-secondary leading-relaxed space-y-1 max-w-[76ch]">
                <div className="font-semibold text-ink">
                  {isExpert
                    ? `Hiện tượng suy biến mode (${scoreEvaluation.mode_score}) trên tỷ số đơn lẻ`
                    : `Lưu ý về tỷ số phổ biến (${scoreEvaluation.mode_score})`}
                </div>
                <p>
                  Mô hình chọn{" "}
                  <span className="font-mono font-semibold text-ink">
                    {scoreEvaluation.mode_score}
                  </span>{" "}
                  ở{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {scoreEvaluation.mode_pred_count.toLocaleString("vi-VN")}/
                    {scoreEvaluation.n_valid.toLocaleString("vi-VN")}
                  </span>{" "}
                  trận (
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {scoreEvaluation.mode_pred_pct.toFixed(1)}%
                  </span>
                  ), gấp{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {ratioMultiple.toFixed(1)}×
                  </span>{" "}
                  tần suất thực tế (
                  <span className="font-mono tabular-nums">
                    {scoreEvaluation.mode_actual_count.toLocaleString("vi-VN")}/
                    {scoreEvaluation.n_valid.toLocaleString("vi-VN")} ={" "}
                    {scoreEvaluation.mode_actual_pct.toFixed(1)}%
                  </span>
                  ). Vì vậy tỷ lệ trúng tỷ số đơn lẻ (
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {likeliestMethod
                      ? `${(likeliestMethod.accuracy * 100).toFixed(2)}%`
                      : "—"}
                  </span>
                  ) chưa vượt mốc luôn đoán{" "}
                  <span className="font-mono">{scoreEvaluation.mode_score}</span> (
                  <span className="font-mono tabular-nums">
                    {naiveMethod
                      ? `${(naiveMethod.accuracy * 100).toFixed(2)}%`
                      : "—"}
                  </span>
                  ); tuy nhiên toàn bộ ma trận xác suất vẫn đạt{" "}
                  {isExpert ? "Poisson Log-Likelihood" : "chỉ số khớp phân phối"}{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {scoreEvaluation.poisson_log_likelihood.toFixed(4)}
                  </span>{" "}
                  nats/trận và{" "}
                  {isExpert ? "Brier Score (Over 2.5)" : "độ lệch dự báo Tổng ≥ 3 bàn"}{" "}
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {scoreEvaluation.brier_over_2_5.toFixed(4)}
                  </span>{" "}
                  (tỷ lệ thực tế ≥ 3 bàn:{" "}
                  <span className="font-mono tabular-nums">
                    {(scoreEvaluation.actual_over_2_5_rate * 100).toFixed(2)}%
                  </span>
                  ).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">
                {isExpert ? "Poisson Log-Likelihood:" : "Khớp ma trận xác suất:"}{" "}
                <span className="font-mono tabular-nums">
                  {scoreEvaluation.poisson_log_likelihood.toFixed(4)} nats/trận
                </span>
              </Badge>
              <Badge tone="neutral">
                {isExpert
                  ? "Brier Score (Over 2.5):"
                  : "Độ lệch Tổng ≥ 3 bàn (Brier):"}{" "}
                <span className="font-mono tabular-nums">
                  {scoreEvaluation.brier_over_2_5.toFixed(4)}
                </span>{" "}
                · Thực tế ≥ 3 bàn:{" "}
                <span className="font-mono tabular-nums">
                  {(scoreEvaluation.actual_over_2_5_rate * 100).toFixed(2)}%
                </span>
              </Badge>
            </div>

            <div className="overflow-x-auto rounded-lg border border-hairline">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-xs uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-left">Phương pháp dự đoán</th>
                    <th className="py-2.5 px-3 text-left">Cơ chế lựa chọn</th>
                    <th className="py-2.5 px-3 text-right">Trúng / Tổng</th>
                    <th className="py-2.5 px-3 text-right">
                      {isExpert ? "Exact Score Acc" : "Tỷ lệ trúng"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {scoreEvaluation.exact_score_methods.map((row) => (
                    <tr
                      key={row.key}
                      className="border-b border-hairline/60 last:border-b-0 hover:bg-subtle/50"
                    >
                      <td className="py-2.5 px-3 font-semibold text-ink whitespace-nowrap">
                        {formatMethodLabel(row.key, row.label, isExpert)}
                      </td>
                      <td className="py-2.5 px-3 text-ink-secondary">
                        {formatMethodMechanism(
                          row.key,
                          row.mechanism,
                          scoreEvaluation.mode_score,
                          isExpert,
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink-secondary whitespace-nowrap">
                        {row.hits.toLocaleString("vi-VN")} /{" "}
                        {row.n.toLocaleString("vi-VN")}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-ink whitespace-nowrap">
                        {(row.accuracy * 100).toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-hairline">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-3 text-left">Thành phần bàn thắng</th>
                  <th className="py-2.5 px-3 text-right">TB thực tế</th>
                  <th className="py-2.5 px-3 text-right">
                    {isExpert ? "TB dự kiến (λ)" : "TB mô hình dự kiến"}
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    {isExpert ? "Std thực tế" : "Độ lệch chuẩn"}
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    {isExpert ? "Var thực tế" : "Phương sai"}
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    {isExpert ? "MAE (Bàn)" : "Sai số TB (MAE)"}
                  </th>
                  <th className="py-2.5 px-3 text-right">
                    {isExpert ? "RMSE (Bàn)" : "Sai số bình phương (RMSE)"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {scoreEvaluation.goal_components.map((row) => (
                  <tr
                    key={row.key}
                    className="border-b border-hairline/60 last:border-b-0 hover:bg-subtle/50"
                  >
                    <td className="py-2.5 px-3 font-semibold text-ink whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink">
                      {row.actual_mean.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink-secondary">
                      {row.pred_mean.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink-secondary">
                      {row.actual_std.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-ink">
                      {row.actual_var.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-positive-ink font-semibold">
                      {row.mae.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-ink-secondary">
                      {row.rmse.toFixed(4)}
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
          Phương sai bàn thắng đội khách {varComparisonWord} đội nhà{" "}
          <strong className="font-mono text-ink tabular-nums">
            {varAbsDiffPct.toFixed(2)}%
          </strong>
          {scoreEvaluation.away_vs_home_var_diff_pct < 0
            ? ", lý giải định lượng vì sao sai số MAE đội khách tự nhiên thấp hơn đội chủ nhà."
            : "."}
        </span>
      </div>
    </section>
  );
}
