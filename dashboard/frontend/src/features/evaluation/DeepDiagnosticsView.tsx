"use client";

import type { FC } from "react";
import { useQuery } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import type { MetaResponse, PostProcessingRow } from "@/types/forecast";
import { PostProcessingChart } from "./PostProcessingChart";
import { SelectivePredictionChart } from "./SelectivePredictionChart";
import { SignificanceDriftPanel } from "./SignificanceDriftPanel";
import { SlicedPerformanceChart } from "./SlicedPerformanceChart";

function toPct(v: number): number {
  return v <= 1 ? v * 100 : v;
}

function pickHoldoutRows(rows: PostProcessingRow[]): {
  base?: PostProcessingRow;
  draw?: PostProcessingRow;
  temp?: PostProcessingRow;
} {
  const holdout = rows.filter((r) => {
    const tag = `${r.dataset} ${r.protocol}`.toLowerCase();
    return tag.includes("holdout") || tag.includes("oos") || tag.includes("test");
  });
  const pool = holdout.length > 0 ? holdout : rows;
  const base =
    pool.find((r) => /base|raw|argmax|m3\b/i.test(r.config) && !/draw|temp|t\*/i.test(r.config)) ??
    pool[0];
  const draw =
    pool.find((r) => /draw|w_draw|thresh/i.test(r.config) && !/temp|t\*/i.test(r.config)) ??
    pool.find((r) => /draw|w_draw|thresh/i.test(r.config));
  const temp =
    pool.find((r) => /temp|calibrat|t\*|\bt=/i.test(r.config) && !/draw/i.test(r.config)) ??
    pool.find((r) => /temp|calibrat|t\*|\bt=/i.test(r.config));
  return { base, draw, temp };
}

export const DeepDiagnosticsView: FC<{ meta?: MetaResponse }> = () => {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const isExpert = audienceMode === "expert";

  const deepQuery = useQuery({
    queryKey: ["evaluation-deep"],
    queryFn: () => forecastApi.getDeepEvaluation(),
  });

  if (deepQuery.isLoading) return <LoadingSkeleton variant="overview" />;
  if (deepQuery.isError) {
    return (
      <ErrorBanner
        message={(deepQuery.error as Error).message}
        onRetry={() => deepQuery.refetch()}
      />
    );
  }

  const data = deepQuery.data;
  if (!data) return null;

  const top50 =
    data.uncertainty_oos.find((r) => r.target_coverage === 50) ??
    data.uncertainty_insample.find((r) => r.target_coverage === 50) ??
    data.uncertainty_oos[data.uncertainty_oos.length - 1] ??
    data.uncertainty_insample[data.uncertainty_insample.length - 1];

  const { base: basePp, draw: drawPp, temp: tempPp } = pickHoldoutRows(
    data.post_processing,
  );
  const f1Lift =
    drawPp && basePp ? toPct(drawPp.macro_f1) - toPct(basePp.macro_f1) : null;
  const llDiff = tempPp && basePp ? tempPp.log_loss - basePp.log_loss : null;

  const sig0 = data.significance_tests[0];

  return (
    <div className="space-y-5">
      <RuledKpiStrip
        items={[
          {
            label: isExpert ? "Top-50% Tự tin" : "Độ chính xác Top-50% tự tin",
            value: top50 ? `${toPct(top50.accuracy).toFixed(1)}%` : "—",
            sublabel: top50
              ? isExpert
                ? `Log Loss ${top50.log_loss.toFixed(4)} · Coverage ${top50.actual_coverage_pct.toFixed(1)}% (n=${top50.n_predicted.toLocaleString("vi-VN")})`
                : `Sai số xác suất ${top50.log_loss.toFixed(4)} · Tỷ lệ phủ ${top50.actual_coverage_pct.toFixed(1)}% (${top50.n_predicted.toLocaleString("vi-VN")} trận)`
              : "Chưa có dữ liệu kiểm định ngoài mẫu",
            tone: "emerald",
          },
          {
            label: isExpert
              ? `Tối ưu dự đoán Hòa (w_draw* = ${data.best_w_draw.toFixed(2)})`
              : "Tối ưu nhận diện trận Hòa",
            value:
              f1Lift !== null
                ? `${f1Lift >= 0 ? "+" : ""}${f1Lift.toFixed(1)} pp`
                : drawPp
                  ? `${toPct(drawPp.macro_f1).toFixed(1)}%`
                  : "—",
            sublabel:
              drawPp && basePp
                ? isExpert
                  ? `Holdout Macro-F1: ${toPct(basePp.macro_f1).toFixed(1)}% → ${toPct(drawPp.macro_f1).toFixed(1)}% · Draw Rec ${toPct(drawPp.draw_recall).toFixed(1)}%`
                  : `Kiểm định ngoài mẫu · Điểm cân bằng 3 kết quả: ${toPct(basePp.macro_f1).toFixed(1)}% → ${toPct(drawPp.macro_f1).toFixed(1)}% · Tỷ lệ bắt đúng trận Hòa ${toPct(drawPp.draw_recall).toFixed(1)}%`
                : `${data.val_season} → ${data.holdout_seasons.join(", ")}`,
            tone: "amber",
          },
          {
            label: isExpert
              ? `Hiệu chuẩn Nhiệt độ (T* = ${data.opt_temperature.toFixed(3)})`
              : "Hiệu chỉnh độ tự tin xác suất",
            value:
              llDiff !== null
                ? `${llDiff >= 0 ? "+" : ""}${llDiff.toFixed(4)}`
                : isExpert
                  ? `T* = ${data.opt_temperature.toFixed(3)}`
                  : "Đã hiệu chỉnh",
            sublabel:
              tempPp && basePp
                ? isExpert
                  ? `Holdout Log Loss: ${basePp.log_loss.toFixed(4)} → ${tempPp.log_loss.toFixed(4)}`
                  : `Sai số xác suất ngoài mẫu: ${basePp.log_loss.toFixed(4)} → ${tempPp.log_loss.toFixed(4)}`
                : `Khớp trên ${data.val_season} (${data.n_val.toLocaleString("vi-VN")} trận)`,
            tone: "violet",
          },
          {
            label: isExpert
              ? "M3 vs M0 (Paired Bootstrap)"
              : "Mô hình chính vs Mốc cơ sở (Kiểm định ghép cặp)",
            value: sig0
              ? sig0.p_value < 0.001
                ? "p < 0.001"
                : `p = ${sig0.p_value.toFixed(3)}`
              : "—",
            sublabel: sig0
              ? isExpert
                ? `Δ ${sig0.metric} = ${sig0.delta >= 0 ? "+" : ""}${sig0.delta.toFixed(4)} [${sig0.ci_low.toFixed(4)}, ${sig0.ci_high.toFixed(4)}]`
                : `Chênh lệch = ${sig0.delta >= 0 ? "+" : ""}${sig0.delta.toFixed(4)} [${sig0.ci_low.toFixed(4)}, ${sig0.ci_high.toFixed(4)}]`
              : isExpert
                ? "Chưa có kiểm định Bootstrap"
                : "Chưa có kiểm định ghép cặp",
            tone: sig0?.significant ? "emerald" : "default",
          },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SelectivePredictionChart
          uncertaintyOos={data.uncertainty_oos}
          uncertaintyInsample={data.uncertainty_insample}
          holdoutSeasons={data.holdout_seasons}
          theme={theme}
          audienceMode={audienceMode}
        />
        <SlicedPerformanceChart
          slicedByPhase={data.sliced_by_phase}
          slicedByTier={data.sliced_by_tier}
          theme={theme}
          audienceMode={audienceMode}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <PostProcessingChart
          drawTuning={data.draw_tuning}
          postProcessing={data.post_processing}
          bestWDraw={data.best_w_draw}
          optTemperature={data.opt_temperature}
          valSeason={data.val_season}
          holdoutSeasons={data.holdout_seasons}
          theme={theme}
          audienceMode={audienceMode}
        />
        <SignificanceDriftPanel
          temporalDrift={data.temporal_drift}
          seasonBoundaries={data.season_boundaries}
          significanceTests={data.significance_tests}
          theme={theme}
          audienceMode={audienceMode}
        />
      </div>
    </div>
  );
};
