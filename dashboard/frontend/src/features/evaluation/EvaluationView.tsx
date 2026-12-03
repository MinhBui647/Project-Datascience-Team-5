"use client";

import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { forecastApi } from "@/lib/api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { RuledKpiStrip } from "@/components/ui/RuledKpiStrip";
import type { MetaResponse } from "@/types/forecast";
import { ModelComparisonChart } from "./ModelComparisonChart";
import { CalibrationConfusionPanel } from "./CalibrationConfusionPanel";
import { RollingGoalsPanel } from "./RollingGoalsPanel";
import { TestPredictionsTable } from "./TestPredictionsTable";

export function EvaluationView({ meta }: { meta?: MetaResponse }) {
  const theme = useDashboardStore((s) => s.theme);
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const isExpert = audienceMode === "expert";

  const evalQuery = useQuery({
    queryKey: ["evaluation-summary"],
    queryFn: () => forecastApi.getEvaluationSummary(),
  });

  if (evalQuery.isLoading) return <LoadingSkeleton variant="overview" />;
  if (evalQuery.isError) {
    return (
      <ErrorBanner
        message={(evalQuery.error as Error).message}
        onRetry={() => evalQuery.refetch()}
      />
    );
  }

  const data = evalQuery.data;
  if (!data) return null;

  const m3 = data.test_metrics.find((m) => m.model.includes("M3"));
  const m4 = data.test_metrics.find((m) => m.model.includes("M4"));
  const m0 = data.test_metrics.find((m) => m.model.includes("M0"));
  const testRangeLabel =
    data.season_breakdown.length > 0
      ? `${data.season_breakdown[0]!.season} – ${data.season_breakdown[data.season_breakdown.length - 1]!.season}`
      : "";
  const lastTestSeason = data.season_breakdown[data.season_breakdown.length - 1];
  const fullSeasonsCount = data.season_breakdown.filter((s) => s.n >= 380).length;

  return (
    <div className="space-y-5">
      <RuledKpiStrip
        items={[
          {
            label: isExpert ? "M3 Log Loss (Mô hình chính)" : "Tỷ lệ đoán đúng kết quả (M3)",
            value: isExpert
              ? (m3 ? m3.log_loss.toFixed(4) : "—")
              : `${(data.accuracy * 100).toFixed(1)}%`,
            sublabel: isExpert
              ? `Đoán đúng ${(data.accuracy * 100).toFixed(1)}% · Tốt hơn hẳn mốc tần suất ${m0 ? (m0.accuracy * 100).toFixed(1) : "—"}%`
              : `Tốt hơn mốc đoán mò M0 (${m0 ? (m0.accuracy * 100).toFixed(1) : "—"}%) · Log Loss ${m3 ? m3.log_loss.toFixed(4) : "—"}`,
            tone: "emerald",
          },
          {
            label: isExpert ? "M4 Dixon–Coles (Tỷ số)" : "Mô hình phân phối tỷ số (M4)",
            value: m4 ? m4.log_loss.toFixed(4) : "—",
            sublabel: `Mốc tần suất cơ sở M0: ${m0 ? m0.log_loss.toFixed(4) : "—"}`,
            tone: "violet",
          },
          {
            label: isExpert
              ? "MAE bàn thắng (Nhà / Khách)"
              : "Sai số bàn thắng TB (Nhà / Khách)",
            value: `${data.home_goal_mae} / ${data.away_goal_mae}`,
            sublabel: `RMSE: ${data.home_goal_rmse} (nhà) · ${data.away_goal_rmse} (khách)`,
            tone: "amber",
          },
          {
            label: isExpert ? "Macro-F1 & Tỷ số chính xác" : "Tỷ lệ đoán trúng tỷ số",
            value: `${(data.exact_score_rate * 100).toFixed(1)}%`,
            sublabel: `Theo tỷ số khớp nhãn H/D/A: ${(data.consistent_exact_score_rate * 100).toFixed(1)}% · Macro-F1 ${(data.macro_f1 * 100).toFixed(1)}%`,
            tone: "default",
          },
        ]}
      />

      <div className="dash-card px-5 py-3.5 flex items-start gap-3 border-l-2 border-l-positive-mark">
        <Info size={16} className="text-positive-ink shrink-0 mt-0.5" />
        <div className="text-xs text-ink-secondary leading-relaxed space-y-1">
          <div className="font-semibold text-ink">
            {isExpert
              ? `Vì sao chọn M3 (Log Loss ${m3 ? m3.log_loss.toFixed(4) : "—"}) làm mô hình chính dù M4 (${m4 ? m4.log_loss.toFixed(4) : "—"} / ${m4 ? (m4.accuracy * 100).toFixed(1) : "—"}%) nhỉnh hơn trên tập Test?`
              : `Vì sao AI chọn M3 làm mô hình chính dù M4 hơi nhỉnh hơn trên ${data.n_test.toLocaleString()} trận kiểm định?`}
          </div>
          <p>
            {isExpert
              ? "M3 được khóa trên tập Dev bằng kiểm định paired bootstrap trước khi mở khóa tập Test (chống p-hacking / chọn theo kết quả cuối), đồng thời giữ khả năng giải thích tường minh từng hệ số đặc trưng; M4 Dixon–Coles đóng vai trò bổ trợ phân phối tỷ số 7×7."
              : "M3 được chốt từ giai đoạn huấn luyện (tập Dev) bằng kiểm định thống kê trước khi mở đề thi Test để tránh chọn mò theo kết quả, đồng thời giải thích rõ từng yếu tố đầu vào. M4 được chạy song song để tính xác suất chi tiết từng tỷ số."}
          </p>
        </div>
      </div>

      <ModelComparisonChart
        rows={data.test_metrics}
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
                  ? `Phân rã hiệu năng theo mùa Test${testRangeLabel ? ` (${testRangeLabel})` : ""}`
                  : "Độ ổn định của AI qua từng mùa giải kiểm định"}
              </h3>
              <p className="dash-card-subtitle">
                {isExpert
                  ? lastTestSeason && lastTestSeason.n < 380
                    ? `So sánh out-of-time giữa ${fullSeasonsCount} mùa trọn vẹn (380 trận) và giai đoạn mùa ${lastTestSeason.season} (${lastTestSeason.n} trận)`
                    : `So sánh out-of-time qua ${data.season_breakdown.length} mùa kiểm định (${data.n_test.toLocaleString()} trận)`
                  : `Kiểm tra xem AI có giữ phong độ ổn định qua ${data.season_breakdown.length} mùa gần nhất hay không`}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-subtle/60 text-ink-muted text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-4 text-left">Mùa</th>
                  <th className="py-2.5 px-3 text-right">Số trận</th>
                  <th className="py-2.5 px-3 text-right">Log Loss</th>
                  <th className="py-2.5 px-3 text-right">Tỷ lệ đúng</th>
                  <th className="py-2.5 px-3 text-right">MAE Bàn nhà</th>
                  <th className="py-2.5 px-4 text-right">MAE Bàn khách</th>
                </tr>
              </thead>
              <tbody>
                {data.season_breakdown.map((row) => (
                  <tr key={row.season} className="border-b border-hairline/60 hover:bg-subtle/50">
                    <td className="py-2.5 px-4 font-mono font-semibold text-ink">
                      {row.season}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">
                      {row.n}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-ink">
                      {row.log_loss.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-positive-ink">
                      {(row.accuracy * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">
                      {row.home_goal_mae.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-ink-secondary">
                      {row.away_goal_mae.toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <CalibrationConfusionPanel
        reliability={data.reliability}
        confusionMatrix={data.confusion_matrix}
        confusionLabels={data.confusion_labels}
        classMetrics={data.class_metrics}
        theme={theme}
        audienceMode={audienceMode}
      />

      <RollingGoalsPanel
        rollingAccuracy={data.rolling_accuracy}
        goalAverages={data.goal_averages}
        nTest={data.n_test}
        theme={theme}
        audienceMode={audienceMode}
      />

      <TestPredictionsTable
        testSeasons={meta?.test_seasons ?? data.season_breakdown.map((s) => s.season)}
        nTest={data.n_test}
      />
    </div>
  );
}
