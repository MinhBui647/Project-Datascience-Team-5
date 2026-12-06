"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Info } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import { TrackRecordGateCard } from "@/features/system/TrackRecordGateCard";
import type { MetaResponse } from "@/types/forecast";
import { CalibrationConfusionPanel } from "./CalibrationConfusionPanel";
import { HypothesisForestChart } from "./HypothesisForestChart";
import { ModelComparisonChart } from "./ModelComparisonChart";
import { PostProcessingChart } from "./PostProcessingChart";
import { RollingGoalsPanel } from "./RollingGoalsPanel";
import { ScoreGoalsEvaluationPanel } from "./ScoreGoalsEvaluationPanel";
import { SelectivePredictionChart } from "./SelectivePredictionChart";
import { SignificanceDriftPanel } from "./SignificanceDriftPanel";
import { SlicedPerformanceChart } from "./SlicedPerformanceChart";
import { TestPredictionsTable } from "./TestPredictionsTable";
import { UnifiedTrustBanner } from "./UnifiedTrustBanner";

export function ModelTrustView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const deepDiagnosticsOpen = useDashboardStore((s) => s.deepDiagnosticsOpen);
  const setDeepDiagnosticsOpen = useDashboardStore((s) => s.setDeepDiagnosticsOpen);
  const isExpert = audienceMode === "expert";

  const deepRef = useRef<HTMLDivElement | null>(null);
  const didAutoScrollRef = useRef(false);

  const evalQuery = useQuery({
    queryKey: ["evaluation-summary"],
    queryFn: () => forecastApi.getEvaluationSummary(),
  });

  const deepQuery = useQuery({
    queryKey: ["evaluation-deep"],
    queryFn: () => forecastApi.getDeepEvaluation(),
    enabled: isExpert || deepDiagnosticsOpen,
  });

  const data = evalQuery.data;

  useEffect(() => {
    if (!data || didAutoScrollRef.current) return;
    const hashMatches =
      typeof window !== "undefined" &&
      window.location.hash === "#deep-diagnostics";
    if ((deepDiagnosticsOpen || hashMatches) && deepRef.current) {
      didAutoScrollRef.current = true;
      deepRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [data, deepDiagnosticsOpen]);

  const nTestHeader = data?.n_test ?? meta?.n_test_matches;
  const testBadgeText = nTestHeader
    ? `${nTestHeader.toLocaleString("vi-VN")} trận kiểm định`
    : "Tập kiểm định Test";

  const pureModels = data
    ? data.test_metrics.filter((m) => !/bookmaker|odds/i.test(m.model))
    : [];
  const m3 = pureModels.find((m) => m.model.includes("M3"));
  const m4 = pureModels.find((m) => m.model.includes("M4"));
  const m0 = pureModels.find((m) => m.model.includes("M0"));

  const deepContent = data ? (
    <>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <CalibrationConfusionPanel
          mode="confusion-only"
          reliability={data.reliability}
          confusionMatrix={data.confusion_matrix}
          confusionLabels={data.confusion_labels}
          classMetrics={data.class_metrics}
          theme={theme}
          audienceMode={audienceMode}
        />
        <RollingGoalsPanel
          mode="goals-only"
          rollingAccuracy={data.rolling_accuracy}
          goalAverages={data.goal_averages}
          nTest={data.n_test}
          theme={theme}
          audienceMode={audienceMode}
        />
      </div>

      <HypothesisForestChart
        hypotheses={data.hypotheses}
        theme={theme}
        audienceMode={audienceMode}
      />

      {deepQuery.isLoading ? (
        <LoadingSkeleton variant="cards" rows={2} />
      ) : deepQuery.isError ? (
        <ErrorBanner
          message={(deepQuery.error as Error).message}
          onRetry={() => void deepQuery.refetch()}
        />
      ) : deepQuery.data ? (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <SelectivePredictionChart
              uncertaintyOos={deepQuery.data.uncertainty_oos}
              uncertaintyInsample={deepQuery.data.uncertainty_insample}
              holdoutSeasons={deepQuery.data.holdout_seasons}
              theme={theme}
              audienceMode={audienceMode}
            />
            <SlicedPerformanceChart
              slicedByPhase={deepQuery.data.sliced_by_phase}
              slicedByTier={deepQuery.data.sliced_by_tier}
              theme={theme}
              audienceMode={audienceMode}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <PostProcessingChart
              drawTuning={deepQuery.data.draw_tuning}
              postProcessing={deepQuery.data.post_processing}
              bestWDraw={deepQuery.data.best_w_draw}
              optTemperature={deepQuery.data.opt_temperature}
              valSeason={deepQuery.data.val_season}
              holdoutSeasons={deepQuery.data.holdout_seasons}
              theme={theme}
              audienceMode={audienceMode}
            />
            <SignificanceDriftPanel
              temporalDrift={deepQuery.data.temporal_drift}
              seasonBoundaries={deepQuery.data.season_boundaries}
              significanceTests={deepQuery.data.significance_tests}
              theme={theme}
              audienceMode={audienceMode}
            />
          </div>
        </>
      ) : null}

      <TrackRecordGateCard mode="live4a-only" pipelineBaseCount={data.n_test} />

      <TestPredictionsTable
        testSeasons={
          meta?.test_seasons ?? data.season_breakdown.map((s) => s.season)
        }
        nTest={data.n_test}
      />
    </>
  ) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Độ tin cậy mô hình"
        description={
          isExpert
            ? `Đánh giá độ sẵn sàng dữ liệu, cổng kiểm chứng thực chiến, hiệu năng chuẩn Pipeline (${testBadgeText}) và chẩn đoán chuyên sâu.`
            : "Hệ thống dự đoán đáng tin đến đâu, độ chuẩn xác qua các mùa giải và danh sách trận kiểm thử lịch sử."
        }
        badges={<Badge tone="info">{testBadgeText}</Badge>}
      />

      {/* Vùng 1: Banner Kết luận & Cổng kiểm chứng duy nhất */}
      <UnifiedTrustBanner
        nTest={data?.n_test ?? meta?.n_test_matches}
        accuracy={data?.accuracy}
      />

      {/* Vùng 2: Hiệu năng cốt lõi */}
      {evalQuery.isLoading ? (
        <LoadingSkeleton variant="overview" />
      ) : evalQuery.isError ? (
        <ErrorBanner
          message={(evalQuery.error as Error).message}
          onRetry={() => void evalQuery.refetch()}
        />
      ) : data ? (
        <>
          <RuledKpiStrip
            items={[
              {
                label: isExpert
                  ? "M3 Log Loss (Mô hình chính)"
                  : "Tỷ lệ đoán đúng kết quả (M3)",
                value: isExpert
                  ? m3
                    ? m3.log_loss.toFixed(4)
                    : "—"
                  : `${(data.accuracy * 100).toFixed(1)}%`,
                sublabel: isExpert
                  ? `Đoán đúng ${(data.accuracy * 100).toFixed(1)}% · Tốt hơn mốc tần suất ${m0 ? (m0.accuracy * 100).toFixed(1) : "—"}%`
                  : `Tốt hơn mốc cơ sở (${m0 ? (m0.accuracy * 100).toFixed(1) : "—"}%) · Sai số xác suất: ${m3 ? m3.log_loss.toFixed(4) : "—"}`,
                tone: "emerald",
              },
              {
                label: isExpert
                  ? "M4 Dixon–Coles (Tỷ số)"
                  : "Mô hình phân phối tỷ số (M4)",
                value: m4 ? m4.log_loss.toFixed(4) : "—",
                sublabel: isExpert
                  ? `Mốc tần suất cơ sở M0: ${m0 ? m0.log_loss.toFixed(4) : "—"}`
                  : `Sai số xác suất mốc cơ sở: ${m0 ? m0.log_loss.toFixed(4) : "—"}`,
                tone: "violet",
              },
              {
                label: isExpert
                  ? "MAE bàn thắng (Nhà / Khách)"
                  : "Sai số bàn thắng TB (Nhà / Khách)",
                value: `${data.home_goal_mae} / ${data.away_goal_mae}`,
                sublabel: isExpert
                  ? `RMSE: ${data.home_goal_rmse} (nhà) · ${data.away_goal_rmse} (khách)`
                  : `Độ lệch bình phương bàn thắng: ${data.home_goal_rmse} (nhà) · ${data.away_goal_rmse} (khách)`,
                tone: "amber",
              },
              {
                label: isExpert
                  ? "Macro-F1 & Tỷ số chính xác"
                  : "Tỷ lệ đoán trúng tỷ số",
                value: `${(data.exact_score_rate * 100).toFixed(1)}%`,
                sublabel: isExpert
                  ? `Theo tỷ số khớp nhãn H/D/A: ${(data.consistent_exact_score_rate * 100).toFixed(1)}% · Macro-F1 ${(data.macro_f1 * 100).toFixed(1)}%`
                  : `Khớp kết quả chính: ${(data.consistent_exact_score_rate * 100).toFixed(1)}% · Điểm cân bằng 3 kết quả ${(data.macro_f1 * 100).toFixed(1)}%`,
                tone: "default",
              },
            ]}
          />

          <div className="dash-card px-5 py-3.5 flex items-start gap-3 border-l-2 border-l-positive-mark">
            <Info
              size={16}
              aria-hidden="true"
              className="text-positive-ink shrink-0 mt-0.5"
            />
            <div className="text-xs text-ink-secondary leading-relaxed space-y-1 max-w-[68ch]">
              <div className="font-semibold text-ink">
                {isExpert
                  ? `Vì sao chọn M3 (${m3 ? m3.log_loss.toFixed(4) : "—"}) thay vì M4 (${m4 ? m4.log_loss.toFixed(4) : "—"}) trên Test?`
                  : `Vì sao chọn M3 làm mô hình chính (${data.n_test.toLocaleString("vi-VN")} trận)?`}
              </div>
              <p>
                {isExpert
                  ? "M3 được khóa trên tập Dev bằng paired bootstrap trước khi mở Test (tránh chọn theo kết quả cuối); M4 Dixon–Coles chạy song song cho ma trận tỷ số 7×7."
                  : "M3 được chốt trên tập kiểm định nội bộ trước khi đánh giá độc lập; M4 chạy song song cho bảng xác suất tỷ số."}
              </p>
            </div>
          </div>

          <ModelComparisonChart
            rows={data.test_metrics}
            nTest={data.n_test}
            theme={theme}
            audienceMode={audienceMode}
          />

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            <CalibrationConfusionPanel
              mode="reliability-only"
              reliability={data.reliability}
              confusionMatrix={data.confusion_matrix}
              confusionLabels={data.confusion_labels}
              classMetrics={data.class_metrics}
              theme={theme}
              audienceMode={audienceMode}
            />

            <div className="space-y-5">
              <RollingGoalsPanel
                mode="rolling-only"
                rollingAccuracy={data.rolling_accuracy}
                goalAverages={data.goal_averages}
                nTest={data.n_test}
                theme={theme}
                audienceMode={audienceMode}
              />

              {data.season_breakdown.length > 0 ? (
                <div className="dash-card">
                  <div className="dash-card-header">
                    <div>
                      <h3 className="dash-card-title">
                        {isExpert
                          ? `Độ ổn định qua ${data.season_breakdown.length} mùa Test`
                          : `Độ ổn định qua ${data.season_breakdown.length} mùa kiểm thử`}
                      </h3>
                      <p className="dash-card-subtitle">
                        {isExpert
                          ? `So sánh out-of-time qua ${data.season_breakdown.length} mùa kiểm định (${data.n_test.toLocaleString("vi-VN")} trận)`
                          : `Kiểm tra độ ổn định của mô hình qua ${data.season_breakdown.length} mùa gần nhất`}
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-xs uppercase tracking-wider">
                          <th className="py-2.5 px-3 text-left">Mùa</th>
                          <th className="py-2.5 px-2.5 text-right">Trận</th>
                          <th className="py-2.5 px-2.5 text-right">
                            {isExpert ? "Log Loss" : "Sai số xác suất"}
                          </th>
                          <th className="py-2.5 px-2.5 text-right">Tỷ lệ đúng</th>
                          <th className="py-2.5 px-3 text-right">
                            {isExpert ? "MAE (N/K)" : "Sai số bàn (N/K)"}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.season_breakdown.map((row) => (
                          <tr
                            key={row.season}
                            className="border-b border-hairline/60 hover:bg-subtle/50"
                          >
                            <td className="py-2.5 px-3 text-left font-mono font-semibold text-ink whitespace-nowrap">
                              {row.season}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono text-ink-secondary tabular-nums">
                              {row.n}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-ink tabular-nums">
                              {row.log_loss.toFixed(4)}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-positive-ink tabular-nums">
                              {(row.accuracy * 100).toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-ink-secondary tabular-nums whitespace-nowrap">
                              {row.home_goal_mae.toFixed(2)} / {row.away_goal_mae.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Vùng 2b: Đánh giá sâu Bàn thắng & Tỷ số */}
          {data.score_evaluation ? (
            <ScoreGoalsEvaluationPanel
              scoreEvaluation={data.score_evaluation}
              theme={theme}
              audienceMode={audienceMode}
            />
          ) : null}

          {/* Vùng 3: Chẩn đoán chuyên sâu */}
          <div id="deep-diagnostics" ref={deepRef} className="scroll-mt-20">
            {isExpert ? (
              <section
                aria-label="Chẩn đoán chuyên sâu"
                className="space-y-5 border-t border-hairline pt-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink">
                      Chẩn đoán chuyên sâu &amp; danh sách{" "}
                      {data.n_test.toLocaleString("vi-VN")} trận kiểm thử
                    </h2>
                    <p className="text-xs text-ink-muted max-w-[68ch]">
                      Ma trận nhầm lẫn, kiểm định 9 giả thuyết H1–H8 &amp; H10,
                      Selective Prediction, Sliced Evaluation, hậu xử lý và độ
                      ổn định theo thời gian.
                    </p>
                  </div>
                  <Badge tone="neutral" size="sm">
                    Chế độ Chuyên sâu
                  </Badge>
                </div>
                {deepContent}
              </section>
            ) : (
              <details
                className="group rounded-xl border border-hairline bg-surface"
                open={deepDiagnosticsOpen}
                onToggle={(e) => {
                  const next = e.currentTarget.open;
                  if (next !== deepDiagnosticsOpen) {
                    setDeepDiagnosticsOpen(next);
                  }
                }}
              >
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink [&::-webkit-details-marker]:hidden">
                  <span>
                    Xem chẩn đoán chuyên sâu &amp; danh sách{" "}
                    {data.n_test.toLocaleString("vi-VN")} trận kiểm thử
                  </span>
                  <ChevronDown
                    size={16}
                    aria-hidden="true"
                    className="shrink-0 text-ink-muted motion-safe:transition-transform group-open:rotate-180"
                  />
                </summary>
                {deepDiagnosticsOpen ? (
                  <div className="border-t border-hairline p-4 sm:p-5 space-y-5">
                    {deepContent}
                  </div>
                ) : null}
              </details>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
